const identity = vi.hoisted(() => ({ id: '' }))
vi.mock('@/infra/auth/session', () => ({ requireBuildingAdmin: async () => identity }))
import { randomUUID } from 'node:crypto'
import { prisma } from '@/infra/db/client'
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

vi.mock('@/infra/storage/r2', () => ({ putObject: vi.fn() }))
vi.mock('@/infra/notifications/email', () => ({ sendPeriodReadyEmail: vi.fn() }))
vi.mock('@/server/metering', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/server/metering')>()),
  readBuildingCounters: vi.fn(),
}))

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
    data: { name: 'Rollup test', buildingAdminId: admin.id, distribuidora: `test-${admin.id}` },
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

  it('approves an incomplete window with a zero line and warning detail', async () => {
    const { building, device } = await fixture()
    const readAt = new Date('2026-09-07T06:00:00Z')
    await prisma.meterSample.deleteMany({ where: { deviceId: device.id, readAt } })
    vi.useFakeTimers({ toFake: ['Date'] })
    vi.setSystemTime(new Date('2026-09-15T12:00:00Z'))
    const completed = await runMonthlyCloseForBuilding(building.id, 2026, 9, 'admin')
    expect(completed).toMatchObject({ status: 'approved', error: null })
    const line = await prisma.billingLine.findFirstOrThrow({ where: { periodId: completed.id } })
    expect(line).toMatchObject({
      detail: `Lecturas incompletas: ${device.providerDeviceId}`,
    })
    expect({ kwh: line.kwh.toString(), amount: line.amount.toString() }).toEqual({
      kwh: '0',
      amount: '0',
    })
  })
})
