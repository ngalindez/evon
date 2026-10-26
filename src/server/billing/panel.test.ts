vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
  getBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
}))
import { money } from '@/lib/money'
import { currentMonthKey, monthSchema, reviewHref } from '@/lib/panel'
import { beforeEach, expect, it, vi } from 'vitest'
import { listPeriodHistory } from './history'
import { getPortfolio } from './portfolio'

const db = vi.hoisted(() => ({ buildings: vi.fn(), tariffs: vi.fn(), periods: vi.fn() }))
vi.mock('@/infra/db/client', () => ({
  prisma: {
    building: { findMany: db.buildings },
    tariff: { findUnique: db.tariffs },
    billingPeriod: { findMany: db.periods },
  },
}))

beforeEach(() => vi.clearAllMocks())

it('opens the exact building and period without relying on a previous cookie selection', () => {
  const url = new URL(reviewHref('building-b', 2026, 9, 'partial-2'), 'http://localhost')
  expect(Object.fromEntries(url.searchParams)).toEqual({
    buildingId: 'building-b',
    month: '2026-09',
    periodId: 'partial-2',
  })
  expect(monthSchema.safeParse('2026-13').success).toBe(false)
  expect(currentMonthKey(new Date('2026-10-01T01:00:00Z'))).toBe('2026-09')
})

it('separates missing setup, stale readings and calculated periods across the portfolio', async () => {
  db.buildings.mockResolvedValue([
    {
      id: 'a',
      distribuidora: 'EDESUR',
      units: [{ meterDevices: [{ samples: [] }, { samples: [{ readAt: new Date() }] }] }],
      billingPeriods: [
        { id: 'failed', status: 'failed' },
        { id: 'approved', status: 'approved' },
      ],
    },
    { id: 'b', distribuidora: 'EDENOR', units: [], billingPeriods: [] },
  ])
  db.tariffs.mockResolvedValue({ distribuidora: 'EDENOR', classification: 'G1' })
  const rows = await getPortfolio(2026, 9)
  expect(rows[0]).toMatchObject({
    deviceCount: 2,
    overdueCount: 1,
    hasTariff: true,
    period: { id: 'approved' },
  })
  expect(rows[1]).toMatchObject({
    unitCount: 0,
    deviceCount: 0,
    overdueCount: 0,
    hasTariff: true,
    period: null,
  })
  expect(db.buildings.mock.calls[0][0].include.billingPeriods.where).toEqual({
    year: 2026,
    month: 9,
  })
})

it('preserves filters, zero-charge units, warnings and exact decimal totals in the list', async () => {
  db.periods.mockResolvedValue([
    {
      id: 'period',
      billingLines: [
        { kwh: money('0.1'), amount: money('0.1'), detail: null },
        { kwh: money('0.2'), amount: money('0.2'), detail: null },
        { kwh: money('0'), amount: money('0'), detail: 'Lecturas incompletas' },
      ],
    },
  ])
  const filters = { buildingId: 'b', year: 2026, month: 9, status: 'pending_review' as const }
  const [row] = await listPeriodHistory(filters)
  expect(db.periods.mock.calls[0][0].where).toEqual({
    ...filters,
    building: { buildingAdminId: 'admin-a' },
  })
  expect(row).toMatchObject({ lineCount: 3, warningCount: 1 })
  expect(row.totalImporte.toString()).toBe('0.3')
  expect(row.totalKwh.toString()).toBe('0.3')
})

it('marks every building unready when the selected month has no tariff', async () => {
  db.buildings.mockResolvedValue([{ id: 'a', units: [], billingPeriods: [] }])
  db.tariffs.mockResolvedValue(null)
  expect((await getPortfolio(2026, 10))[0].hasTariff).toBe(false)
  expect(db.tariffs).toHaveBeenCalledWith({
    where: {
      distribuidora_classification_effectiveFrom: {
        distribuidora: 'EDENOR',
        classification: 'G1',
        effectiveFrom: new Date('2026-10-01T03:00:00Z'),
      },
    },
  })
})
