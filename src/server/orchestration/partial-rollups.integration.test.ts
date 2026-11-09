const identity = vi.hoisted(() => ({ id: '' }))
vi.mock('@/infra/auth/session', () => ({ requireBuildingAdmin: async () => identity }))
import { randomUUID } from 'node:crypto'
import { prisma } from '@/infra/db/client'
import { sendOpsAlert } from '@/infra/notifications/alerts'
import { sendPeriodReadyEmail } from '@/infra/notifications/email'
import { putObject } from '@/infra/storage/r2'
import { billingPeriodWindow } from '@/lib/billing-period'
import { approvePeriod } from '@/server/billing/approve'
import { findSelectedPeriod } from '@/server/billing/selection'
import { unapprovePeriod } from '@/server/billing/unapprove'
import { readBuildingCounters } from '@/server/metering'
import { buildCsvForPeriod } from '@/server/output/period-csv'
import { afterAll, afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { runMonthlyCloseForBuilding } from './billing-cycle'
import { closeDueBuildings } from './monthly-close-queue'

vi.mock('@/infra/storage/r2', () => ({ putObject: vi.fn() }))
vi.mock('@/infra/notifications/email', () => ({ sendPeriodReadyEmail: vi.fn() }))
vi.mock('@/server/metering', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/server/metering')>()),
  readBuildingCounters: vi.fn(async () => ({
    total: 0,
    ok: 0,
    failed: 0,
    failures: [],
    offline: [],
  })),
}))
vi.mock('@/infra/notifications/alerts', () => ({ sendOpsAlert: vi.fn() }))

const databaseUrl = process.env.TEST_DATABASE_URL
const enabled =
  databaseUrl != null &&
  process.env.DATABASE_URL === databaseUrl &&
  new URL(databaseUrl).hostname === '127.0.0.1'
const adminIds: string[] = []

async function fixture() {
  const admin = await prisma.buildingAdmin.create({
    data: { name: 'Rollup test', email: `${randomUUID()}@example.test` },
  })
  identity.id = admin.id
  adminIds.push(admin.id)
  const building = await prisma.building.create({
    data: { name: 'Rollup test', buildingAdminId: admin.id, distribuidora: 'EDENOR' },
  })
  const unit = await prisma.unit.create({ data: { buildingId: building.id, label: '1 A' } })
  const device = await prisma.meterDevice.create({
    data: { unitId: unit.id, providerDeviceId: randomUUID() },
  })
  await prisma.tariff.upsert({
    where: {
      distribuidora_classification_effectiveFrom: {
        distribuidora: 'EDENOR',
        classification: 'G1',
        effectiveFrom: new Date('2026-09-01T03:00:00Z'),
      },
    },
    update: {},
    create: {
      distribuidora: 'EDENOR',
      classification: 'G1',
      sourceUrl: 'https://example.test/tariffs',
      effectiveFrom: new Date('2026-09-01T03:00:00Z'),
      pricePerKwh: '100',
    },
  })
  await prisma.meterSample.createMany({
    data: Array.from({ length: 31 }, (_, index) => ({
      deviceId: device.id,
      counterKwh: String(100 + index),
      rawPayload: {},
      readAt: new Date(Date.UTC(2026, 8, index + 1, 6)),
    })),
  })
  return { building, unit, device }
}

beforeEach(() => vi.clearAllMocks())
afterEach(() => vi.useRealTimers())
afterAll(async () => {
  if (!enabled) return
  for (const id of adminIds) {
    await prisma.buildingAdmin.delete({ where: { id } })
  }
  await prisma.tariff.deleteMany({ where: { sourceUrl: 'https://example.test/tariffs' } })
  await prisma.$disconnect()
})

describe.runIf(enabled)('partial rollups against migrated PostgreSQL', () => {
  it('fails a close without its exact month tariff and preserves approved bills', async () => {
    const { building } = await fixture()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-02T12:00:00Z'))
    const approved = await runMonthlyCloseForBuilding(building.id, 2026, 9, 'admin')
    const before = await prisma.billingLine.findMany({ where: { periodId: approved.id } })
    await prisma.tariff.deleteMany({ where: { sourceUrl: 'https://example.test/tariffs' } })
    expect((await runMonthlyCloseForBuilding(building.id, 2026, 9, 'admin')).id).toBe(approved.id)
    expect(await prisma.billingLine.findMany({ where: { periodId: approved.id } })).toEqual(before)
    vi.setSystemTime(new Date('2026-09-15T12:00:00Z'))
    await expect(runMonthlyCloseForBuilding(building.id, 2026, 9, 'admin')).rejects.toThrow(
      'No hay tarifa EDENOR G1 para 9/2026',
    )
    const failed = await prisma.billingPeriod.findFirstOrThrow({
      where: { buildingId: building.id, status: 'failed' },
    })
    expect(await prisma.billingLine.count({ where: { periodId: failed.id } })).toBe(0)
  })

  it('does not expose internal provider errors and retries the failed period', async () => {
    const { building } = await fixture()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-02T12:00:00Z'))
    vi.mocked(readBuildingCounters).mockRejectedValueOnce(new Error('private-provider-detail'))
    await expect(runMonthlyCloseForBuilding(building.id, 2026, 9, 'cron')).rejects.toThrow(
      'No se pudo completar el cierre',
    )
    const failed = await prisma.billingPeriod.findFirstOrThrow({
      where: { buildingId: building.id },
    })
    expect(failed.status).toBe('failed')
    expect(failed.error).not.toContain('private-provider-detail')
    const recovered = await runMonthlyCloseForBuilding(building.id, 2026, 9, 'cron')
    expect(recovered).toMatchObject({ id: failed.id, status: 'pending_review', error: null })
  })
  it('sends a failed full month retried from the panel through review, like the cron', async () => {
    const { building } = await fixture()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-02T12:00:00Z'))
    vi.mocked(readBuildingCounters).mockRejectedValueOnce(new Error('database unavailable'))
    await expect(runMonthlyCloseForBuilding(building.id, 2026, 9, 'cron')).rejects.toThrow()
    vi.mocked(readBuildingCounters).mockClear()

    const retried = await runMonthlyCloseForBuilding(building.id, 2026, 9, 'admin')
    expect(retried).toMatchObject({ status: 'pending_review', approvedAt: null, error: null })
    expect(readBuildingCounters).toHaveBeenCalledWith(building.id)
    expect(putObject).toHaveBeenCalled()
    expect(sendPeriodReadyEmail).toHaveBeenCalledWith(
      expect.objectContaining({ idempotencyKey: `period-ready-${retried.id}` }),
    )
  })

  it('closes past an unreadable breaker using the morning reading, and alerts the team', async () => {
    const { building, device } = await fixture()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-02T12:00:00Z'))
    vi.mocked(readBuildingCounters).mockResolvedValueOnce({
      total: 1,
      ok: 0,
      failed: 1,
      failures: [{ providerDeviceId: device.providerDeviceId, error: 'Tuya HTTP 504' }],
      offline: [],
    })
    const closed = await runMonthlyCloseForBuilding(building.id, 2026, 9, 'cron')
    expect(closed).toMatchObject({ status: 'pending_review', error: null })
    expect(sendOpsAlert).toHaveBeenCalledWith(
      expect.objectContaining({
        key: `close-devices-${closed.id}`,
        lines: expect.arrayContaining([
          `Sin respuesta: ${device.providerDeviceId} (Tuya HTTP 504)`,
        ]),
      }),
    )
  })

  it('approves partials, preserves their downloads, and independently closes the full month', async () => {
    const { building } = await fixture()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-15T12:00:00Z'))
    const partial = await runMonthlyCloseForBuilding(building.id, 2026, 9, 'admin')
    expect(partial).toMatchObject({
      status: 'approved',
      periodEnd: new Date('2026-09-15T03:00:00Z'),
    })
    expect(partial.approvedAt).not.toBeNull()
    expect(readBuildingCounters).not.toHaveBeenCalled()
    expect(putObject).not.toHaveBeenCalled()
    expect(sendPeriodReadyEmail).not.toHaveBeenCalled()
    expect(await prisma.outputFile.count({ where: { periodId: partial.id } })).toBe(0)
    const csv = await buildCsvForPeriod(partial.id, identity.id)
    expect(csv.body).toContain('unidad,monto,kwh,fecha_inicio,fecha_fin\n')
    expect(csv.body).toContain(',1400,14.00,2026-09-01,2026-09-14')
    await expect(
      unapprovePeriod({ buildingId: building.id, periodId: partial.id }),
    ).rejects.toThrow('parciales')
    expect((await runMonthlyCloseForBuilding(building.id, 2026, 9, 'admin')).id).toBe(partial.id)
    await expect(runMonthlyCloseForBuilding(building.id, 2026, 9, 'cron')).rejects.toThrow(
      'mes completo',
    )

    vi.setSystemTime(new Date('2026-09-20T12:00:00Z'))
    const later = await runMonthlyCloseForBuilding(building.id, 2026, 9, 'admin')
    expect(later.id).not.toBe(partial.id)
    expect((await findSelectedPeriod(building.id, { year: 2026, month: 9 }))?.id).toBe(later.id)

    vi.setSystemTime(new Date('2026-10-02T12:00:00Z'))
    const monthly = await runMonthlyCloseForBuilding(building.id, 2026, 9, 'cron')
    expect(readBuildingCounters).toHaveBeenCalledWith(building.id)
    expect(putObject).toHaveBeenCalled()
    expect(sendPeriodReadyEmail).toHaveBeenCalledTimes(1)
    expect(monthly).toMatchObject({
      status: 'pending_review',
      approvedAt: null,
      periodEnd: new Date('2026-10-01T03:00:00Z'),
    })
    expect((await findSelectedPeriod(building.id, { year: 2026, month: 9 }))?.id).toBe(monthly.id)
    expect((await findSelectedPeriod(building.id, { year: 2026, month: 9 }, partial.id))?.id).toBe(
      partial.id,
    )
    await expect(
      findSelectedPeriod('another-building', { year: 2026, month: 9 }, partial.id),
    ).rejects.toThrow('no pertenece')
    expect((await buildCsvForPeriod(monthly.id, identity.id)).body).toContain(
      ',3000,30.00,2026-09-01,2026-09-30',
    )
    expect(await buildCsvForPeriod(partial.id, identity.id)).toEqual(csv)
    expect((await runMonthlyCloseForBuilding(building.id, 2026, 9, 'cron')).id).toBe(monthly.id)
    expect(
      (await approvePeriod({ buildingId: building.id, periodId: monthly.id })).period.status,
    ).toBe('approved')
    expect(
      (await unapprovePeriod({ buildingId: building.id, periodId: monthly.id })).period.status,
    ).toBe('pending_review')
    await expect(
      prisma.billingPeriod.update({
        where: { id: partial.id },
        data: { status: 'pending_review' },
      }),
    ).rejects.toMatchObject({ code: 'P2002' })
    expect(await prisma.billingPeriod.count({ where: { buildingId: building.id } })).toBe(3)
  })

  it('claims one writer under concurrent requests and rejects duplicate date windows', async () => {
    const { building } = await fixture()
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-10-02T12:00:00Z'))
    const results = await Promise.allSettled([
      runMonthlyCloseForBuilding(building.id, 2026, 9, 'cron'),
      runMonthlyCloseForBuilding(building.id, 2026, 9, 'cron'),
    ])
    expect(results.some((result) => result.status === 'fulfilled')).toBe(true)
    const periods = await prisma.billingPeriod.findMany({ where: { buildingId: building.id } })
    expect(periods).toHaveLength(1)
    expect(periods[0].status).toBe('pending_review')
    const full = billingPeriodWindow(2026, 9)
    await expect(
      prisma.billingPeriod.create({
        data: {
          buildingId: building.id,
          year: 2026,
          month: 9,
          periodStart: full.from,
          periodEnd: full.to,
          status: 'approved',
        },
      }),
    ).rejects.toMatchObject({ code: 'P2002' })
  })

  it('reclaims only abandoned processing periods, once, without re-emailing', async () => {
    const { building } = await fixture()
    const window = billingPeriodWindow(2026, 9)
    const period = await prisma.billingPeriod.create({
      data: {
        buildingId: building.id,
        year: 2026,
        month: 9,
        status: 'processing',
        periodStart: window.from,
        periodEnd: window.to,
      },
    })
    await prisma.billingPeriod.update({
      where: { id: period.id },
      data: { updatedAt: new Date(Date.now() - 60_000) },
    })
    await expect(runMonthlyCloseForBuilding(building.id, 2026, 9, 'cron')).rejects.toThrow(
      'ya está siendo procesado',
    )
    expect(sendPeriodReadyEmail).not.toHaveBeenCalled()

    await prisma.billingPeriod.update({
      where: { id: period.id },
      data: { updatedAt: new Date(Date.now() - 16 * 60_000) },
    })
    const results = await Promise.allSettled([
      runMonthlyCloseForBuilding(building.id, 2026, 9, 'cron'),
      runMonthlyCloseForBuilding(building.id, 2026, 9, 'cron'),
    ])
    expect(results.some((result) => result.status === 'fulfilled')).toBe(true)
    expect(sendPeriodReadyEmail).toHaveBeenCalledTimes(1)
    expect(
      await prisma.billingPeriod.findUniqueOrThrow({ where: { id: period.id } }),
    ).toMatchObject({ status: 'pending_review', error: null })
    expect(await prisma.billingLine.count({ where: { periodId: period.id } })).toBe(1)
  })

  it('closes the other buildings past a failing one, then retries it on the next run', async () => {
    const bad = (await fixture()).building
    const good = (await fixture()).building
    vi.mocked(readBuildingCounters).mockImplementation(async (buildingId) => {
      if (buildingId === bad.id) throw new Error('private-provider-detail')
      return { total: 0, ok: 0, failed: 0, failures: [], offline: [] }
    })
    const cutoff = () => Date.now() + 60_000

    const first = await closeDueBuildings(2026, 9, cutoff())
    expect(first.failed).toContain(bad.id)
    expect(first.closed).toContain(good.id)
    const periodOf = (buildingId: string) =>
      prisma.billingPeriod.findFirstOrThrow({ where: { buildingId, year: 2026, month: 9 } })
    expect(await periodOf(bad.id)).toMatchObject({ status: 'failed' })
    const closed = await periodOf(good.id)
    expect(closed).toMatchObject({ status: 'pending_review' })

    vi.mocked(readBuildingCounters).mockReset()
    const second = await closeDueBuildings(2026, 9, cutoff())
    expect(second.closed).toContain(bad.id)
    expect(second.closed).not.toContain(good.id)
    expect(await periodOf(bad.id)).toMatchObject({ status: 'pending_review', error: null })

    const emailsFor = (periodId: string) =>
      vi
        .mocked(sendPeriodReadyEmail)
        .mock.calls.filter(([email]) => email.idempotencyKey === `period-ready-${periodId}`)
    expect(emailsFor(closed.id)).toHaveLength(1)
    expect(emailsFor((await periodOf(bad.id)).id)).toHaveLength(1)
  })

  it('bills across a missing day and warns, but zeroes a device without its closing reading', async () => {
    const { building, device } = await fixture()
    await prisma.meterSample.deleteMany({
      where: { deviceId: device.id, readAt: new Date('2026-09-07T06:00:00Z') },
    })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-15T12:00:00Z'))
    const gap = await runMonthlyCloseForBuilding(building.id, 2026, 9, 'admin')
    expect(gap).toMatchObject({ status: 'approved', error: null })
    const gapLine = await prisma.billingLine.findFirstOrThrow({ where: { periodId: gap.id } })
    expect(gapLine.detail).toBe(`Días sin lectura (${device.providerDeviceId}): 07/09`)
    expect({ kwh: gapLine.kwh.toString(), amount: gapLine.amount.toString() }).toEqual({
      kwh: '14',
      amount: '1400',
    })

    await prisma.meterSample.deleteMany({
      where: { deviceId: device.id, readAt: new Date('2026-09-20T06:00:00Z') },
    })
    vi.setSystemTime(new Date('2026-09-20T12:00:00Z'))
    const noCutoff = await runMonthlyCloseForBuilding(building.id, 2026, 9, 'admin')
    const line = await prisma.billingLine.findFirstOrThrow({ where: { periodId: noCutoff.id } })
    expect(line.detail).toContain(`Lecturas incompletas: ${device.providerDeviceId}`)
    expect({ kwh: line.kwh.toString(), amount: line.amount.toString() }).toEqual({
      kwh: '0',
      amount: '0',
    })
  })
})
