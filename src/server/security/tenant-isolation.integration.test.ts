import { createHash, randomUUID } from 'node:crypto'
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const identity = vi.hoisted(() => ({ id: '', authenticated: true }))
const cloud = vi.hoisted(() => ({
  authenticate: vi.fn(),
  isOnline: vi.fn(async () => true),
  readCounter: vi.fn(),
}))
vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: async () => {
    if (!identity.authenticated) throw new Error('unauthenticated')
    return { id: identity.id }
  },
  getBuildingAdmin: async () => (identity.authenticated ? { id: identity.id } : null),
}))
vi.mock('@/connectors/tuya/tuya-connector', () => ({
  TuyaConnector: class {
    isOnline = cloud.isOnline
    authenticate = cloud.authenticate
    readCounter = cloud.readCounter
  },
}))

import { GET as csv } from '@/app/api/periods/[id]/csv/route'
import { GET as pdf } from '@/app/api/periods/[id]/units/[unitId]/pdf/route'
import { authenticateCredentials } from '@/infra/auth/credentials'
import { hashPassword } from '@/infra/auth/password'
import { prisma } from '@/infra/db/client'
import { approvePeriod } from '@/server/billing/approve'
import { countPeriodsPendingReview } from '@/server/billing/pending-count'
import { getPortfolio, listUnfinishedMonths } from '@/server/billing/portfolio'
import { getPeriodReview } from '@/server/billing/review'
import { findSelectedPeriod } from '@/server/billing/selection'
import { unapprovePeriod } from '@/server/billing/unapprove'
import * as catalog from '@/server/catalog'
import {
  getLatestSample,
  getUsageSeries,
  pollAllDevices,
  readBuildingCounters,
  readDeviceCounter,
} from '@/server/metering'
import { runMonthlyCloseForBuilding } from '@/server/orchestration/billing-cycle'
import { buildCsvForPeriod } from '@/server/output/period-csv'

const url = process.env.TEST_DATABASE_URL
const enabled = !!url && process.env.DATABASE_URL === url && new URL(url).hostname === '127.0.0.1'
const ids: string[] = []

async function fixture(label: string) {
  const admin = await prisma.buildingAdmin.create({
    data: { name: label, email: `${randomUUID()}@example.test` },
  })
  ids.push(admin.id)
  const building = await prisma.building.create({
    data: { name: label, buildingAdminId: admin.id, distribuidora: 'EDENOR' },
  })
  const unit = await prisma.unit.create({ data: { buildingId: building.id, label } })
  const providerDeviceId = randomUUID()
  await prisma.meterDeviceRegistration.create({
    data: { providerDeviceId, buildingAdminId: admin.id },
  })
  const device = await prisma.meterDevice.create({ data: { unitId: unit.id, providerDeviceId } })
  await prisma.meterSample.createMany({
    data: [1, 2].map((day) => ({
      deviceId: device.id,
      readAt: new Date(`2026-10-0${day}T06:00:00Z`),
      counterKwh: String(day),
      rawPayload: {},
    })),
  })
  const period = await prisma.billingPeriod.create({
    data: {
      buildingId: building.id,
      year: 2026,
      month: 10,
      periodStart: new Date('2026-10-01T03:00:00Z'),
      periodEnd: new Date('2026-11-01T03:00:00Z'),
      status: 'pending_review',
    },
  })
  await prisma.billingLine.create({
    data: { periodId: period.id, unitId: unit.id, kwh: '1', amount: '10', pricingBreakdown: [] },
  })
  return { admin, building, unit, device, period }
}

describe.runIf(enabled)('administrator isolation against PostgreSQL', () => {
  let a: Awaited<ReturnType<typeof fixture>>
  let b: Awaited<ReturnType<typeof fixture>>
  beforeAll(async () => {
    a = await fixture('A')
    b = await fixture('B')
  })
  beforeEach(() => {
    identity.id = a.admin.id
    identity.authenticated = true
    vi.clearAllMocks()
  })
  afterAll(async () => {
    for (const id of ids) await prisma.buildingAdmin.delete({ where: { id } })
    await prisma.$disconnect()
  })

  it('scopes lists, aggregates, details, readings and billing history', async () => {
    expect((await catalog.listBuildings()).map((row) => row.id)).toEqual([a.building.id])
    expect(
      (await catalog.listBuildingsWithCounts()).map((row) => [
        row.id,
        row.unitCount,
        row.deviceCount,
      ]),
    ).toEqual([[a.building.id, 1, 1]])
    expect(await catalog.getBuilding(b.building.id)).toBeNull()
    expect(await catalog.getUnit(b.unit.id)).toBeNull()
    expect(await catalog.getMeterDevice(b.device.id)).toBeNull()
    expect(await catalog.listUnits(b.building.id)).toEqual([])
    expect(await catalog.listUnitsForBuilding(b.building.id)).toEqual([])
    expect(await catalog.listDeviceRows(b.building.id)).toEqual([])
    expect((await catalog.listDeviceRows()).map((row) => row.id)).toEqual([a.device.id])
    expect((await getPortfolio(2026, 10)).map((row) => row.id)).toEqual([a.building.id])
    expect(await listUnfinishedMonths()).toEqual([{ key: '2026-10', count: 1 }])
    expect(await countPeriodsPendingReview()).toBe(1)
    expect(await getLatestSample(b.device.id)).toBeNull()
    expect(await getUsageSeries(b.device.id, 'day')).toEqual([])
    expect((await getUsageSeries(a.device.id, 'day'))[0].kwh).toBe(1)
    await expect(getPeriodReview(b.building.id, { year: 2026, month: 10 })).rejects.toThrow()
    await expect(
      findSelectedPeriod(b.building.id, { year: 2026, month: 10 }, b.period.id),
    ).rejects.toThrow()
    expect((await getPeriodReview(a.building.id, { year: 2026, month: 10 })).rows[0].unitId).toBe(
      a.unit.id,
    )
  })

  it('rejects foreign writes, parent IDs and device registrations before any side effects', async () => {
    await expect(
      catalog.updateBuilding(b.building.id, { name: 'stolen', distribuidora: 'EDENOR' }),
    ).rejects.toThrow()
    await expect(catalog.deleteBuilding(b.building.id)).rejects.toThrow()
    await expect(catalog.createUnit(b.building.id, { label: 'stolen' })).rejects.toThrow()
    await expect(catalog.updateUnit(b.unit.id, { label: 'stolen' })).rejects.toThrow()
    await expect(catalog.deleteUnit(b.unit.id)).rejects.toThrow()
    await expect(
      catalog.updateMeterDevice(a.device.id, {
        unitId: b.unit.id,
        providerDeviceId: a.device.providerDeviceId,
      }),
    ).rejects.toThrow()
    await expect(
      catalog.updateMeterDevice(b.device.id, {
        unitId: a.unit.id,
        providerDeviceId: a.device.providerDeviceId,
      }),
    ).rejects.toThrow()
    await expect(
      catalog.updateMeterDevice(a.device.id, {
        unitId: a.unit.id,
        providerDeviceId: b.device.providerDeviceId,
      }),
    ).rejects.toThrow()
    await expect(
      catalog.createMeterDevice({ unitId: a.unit.id, providerDeviceId: randomUUID() }),
    ).rejects.toThrow('no está habilitado')
    await expect(catalog.deleteMeterDevice(b.device.id)).rejects.toThrow()
    await expect(readDeviceCounter(b.device.id)).rejects.toThrow()
    await expect(
      approvePeriod({ buildingId: b.building.id, periodId: b.period.id }),
    ).rejects.toThrow()
    await expect(
      unapprovePeriod({ buildingId: b.building.id, periodId: b.period.id }),
    ).rejects.toThrow()
    await expect(runMonthlyCloseForBuilding(b.building.id, 2026, 10, 'admin')).rejects.toThrow(
      'Consorcio no encontrado',
    )
    expect(cloud.authenticate).not.toHaveBeenCalled()
    expect(await prisma.meterDevice.findUnique({ where: { id: a.device.id } })).toMatchObject({
      unitId: a.unit.id,
      providerDeviceId: a.device.providerDeviceId,
    })
    expect(await prisma.building.findUnique({ where: { id: b.building.id } })).toMatchObject({
      name: 'B',
    })
    const created = await catalog.createBuilding({ name: 'Owned', distribuidora: 'EDENOR' })
    expect(created.buildingAdminId).toBe(a.admin.id)
    await catalog.deleteBuilding(created.id)
  })

  it('protects direct CSV/PDF routes, including mismatched period and unit IDs', async () => {
    const request = new Request('http://localhost')
    const foreignCsv = { params: Promise.resolve({ id: b.period.id }) }
    const foreignPdf = { params: Promise.resolve({ id: b.period.id, unitId: b.unit.id }) }
    identity.authenticated = false
    expect((await csv(request, foreignCsv)).status).toBe(401)
    expect((await pdf(request, foreignPdf)).status).toBe(401)
    await expect(catalog.listBuildings()).rejects.toThrow('unauthenticated')
    identity.authenticated = true
    expect((await csv(request, foreignCsv)).status).toBe(404)
    expect((await pdf(request, foreignPdf)).status).toBe(404)
    expect(
      (await pdf(request, { params: Promise.resolve({ id: a.period.id, unitId: b.unit.id }) }))
        .status,
    ).toBe(404)
    await expect(buildCsvForPeriod(b.period.id, a.admin.id)).rejects.toThrow()
    expect((await csv(request, { params: Promise.resolve({ id: a.period.id }) })).status).toBe(200)
    await approvePeriod({ buildingId: a.building.id, periodId: a.period.id })
    expect(
      (await pdf(request, { params: Promise.resolve({ id: a.period.id, unitId: a.unit.id }) }))
        .status,
    ).toBe(200)
    await unapprovePeriod({ buildingId: a.building.id, periodId: a.period.id })
    const events = await prisma.billingPeriodEvent.findMany({
      where: { period: { building: { buildingAdminId: { in: [a.admin.id, b.admin.id] } } } },
      orderBy: { createdAt: 'asc' },
      select: { periodId: true, kind: true, unitId: true },
    })
    expect(events).toEqual([
      { periodId: a.period.id, kind: 'csv_downloaded', unitId: null },
      { periodId: a.period.id, kind: 'approved', unitId: null },
      { periodId: a.period.id, kind: 'pdf_downloaded', unitId: a.unit.id },
      { periodId: a.period.id, kind: 'unapproved', unitId: null },
    ])
  })

  it('records offline and unconfirmed checks without accepting a cached counter', async () => {
    const deviceId = a.device.id
    const previous = await getLatestSample(deviceId)
    cloud.isOnline.mockResolvedValueOnce(false)
    await expect(readDeviceCounter(deviceId)).rejects.toThrow('desconectado')
    expect((await catalog.listDeviceRows(a.building.id))[0]?.connectionCheck?.online).toBe(false)
    cloud.isOnline.mockRejectedValueOnce(new Error('provider unavailable'))
    await expect(readDeviceCounter(deviceId)).rejects.toThrow('provider unavailable')
    expect((await catalog.listDeviceRows(a.building.id))[0]?.connectionCheck?.online).toBeNull()
    expect(cloud.readCounter).not.toHaveBeenCalled()
    expect(await getLatestSample(deviceId)).toEqual(previous)
  })

  it('continues a closing snapshot when Tuya confirms that a meter is offline', async () => {
    cloud.isOnline.mockResolvedValueOnce(false)
    await readBuildingCounters(a.building.id)
    expect(cloud.readCounter).not.toHaveBeenCalled()
    expect((await catalog.listDeviceRows(a.building.id))[0]?.connectionCheck?.online).toBe(false)
  })

  it('keeps scheduled sampling independent of a browser session', async () => {
    identity.authenticated = false
    cloud.readCounter.mockResolvedValue({ counterKwh: '3', readAt: new Date(), raw: {} })
    const result = await pollAllDevices()
    expect(result.failed).toBe(0)
    expect(result.ok).toBeGreaterThanOrEqual(2)
    expect(cloud.readCounter).toHaveBeenCalledWith(a.device.providerDeviceId)
    expect(cloud.readCounter).toHaveBeenCalledWith(b.device.providerDeviceId)
  })

  it('verifies normalized credentials and atomically limits login attempts', async () => {
    const password = 'integration-password'
    await prisma.buildingAdmin.update({
      where: { id: a.admin.id },
      data: { passwordHash: await hashPassword(password) },
    })
    expect(
      await authenticateCredentials({ email: ` ${a.admin.email.toUpperCase()} `, password }),
    ).toMatchObject({ id: a.admin.id })
    expect(
      await authenticateCredentials({ email: a.admin.email, password: 'incorrect' }),
    ).toBeNull()
    expect(await authenticateCredentials({ email: b.admin.email, password })).toBeNull()
    expect(await authenticateCredentials({ email: 'invalid', password })).toBeNull()
    const key = createHash('sha256').update(a.admin.email).digest('hex')
    await prisma.$executeRaw`UPDATE login_attempts SET attempts = 9 WHERE key = ${key}`
    const attempts = await Promise.all([
      authenticateCredentials({ email: a.admin.email, password }),
      authenticateCredentials({ email: a.admin.email, password }),
    ])
    expect(attempts.filter(Boolean)).toHaveLength(1)
    expect(await authenticateCredentials({ email: a.admin.email, password })).toBeNull()
    await prisma.$executeRaw`UPDATE login_attempts SET expires_at = NOW() - INTERVAL '1 second' WHERE key = ${key}`
    expect(await authenticateCredentials({ email: a.admin.email, password })).toMatchObject({
      id: a.admin.id,
    })
  }, 20000)
})
