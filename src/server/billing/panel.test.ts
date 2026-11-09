vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
  getBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
}))
import { money } from '@/lib/money'
import { currentMonthKey, lastClosedMonthKey, monthSchema, reviewHref } from '@/lib/panel'
import { beforeEach, expect, it, vi } from 'vitest'
import { getMonthBounds, getPortfolio, listUnfinishedMonths } from './portfolio'

const db = vi.hoisted(() => ({
  buildings: vi.fn(),
  tariffs: vi.fn(),
  periods: vi.fn(),
  earliest: vi.fn(),
}))
vi.mock('@/infra/db/client', () => ({
  prisma: {
    building: { findMany: db.buildings },
    tariff: { findMany: db.tariffs },
    billingPeriod: { findMany: db.periods, findFirst: db.earliest },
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
        { id: 'failed', status: 'failed', billingLines: [] },
        { id: 'approved', status: 'approved', billingLines: [] },
      ],
    },
    { id: 'b', distribuidora: 'EDENOR', units: [], billingPeriods: [] },
  ])
  db.tariffs.mockResolvedValue([{ distribuidora: 'EDENOR' }])
  const rows = await getPortfolio(2026, 9)
  expect(rows[0]).toMatchObject({
    deviceCount: 2,
    overdueCount: 1,
    hasTariff: false,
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

it('keeps zero-charge units, warnings and exact decimal totals in the selected period', async () => {
  db.buildings.mockResolvedValue([
    {
      id: 'a',
      distribuidora: 'EDENOR',
      units: [],
      billingPeriods: [
        {
          id: 'period',
          status: 'pending_review',
          billingLines: [
            { amount: money('0.1'), detail: null },
            { amount: money('0.2'), detail: null },
            { amount: money('0'), detail: 'Lecturas incompletas' },
          ],
        },
      ],
    },
  ])
  db.tariffs.mockResolvedValue([])
  const [row] = await getPortfolio(2026, 9)
  expect(row.period).toMatchObject({ lineCount: 3, warningCount: 1, total: '0.3' })
})

it('groups months with unfinished full periods, scoped to the administrator', async () => {
  const full = (month: number) => ({
    year: 2026,
    month,
    periodStart: new Date(Date.UTC(2026, month - 1, 1, 3)),
    periodEnd: new Date(Date.UTC(2026, month, 1, 3)),
  })
  db.periods.mockResolvedValue([
    full(10),
    full(10),
    { ...full(10), periodEnd: new Date('2026-10-15T03:00:00Z') },
    full(9),
  ])
  expect(await listUnfinishedMonths()).toEqual([
    { key: '2026-10', count: 2 },
    { key: '2026-09', count: 1 },
  ])
  expect(db.periods.mock.calls[0][0].where).toEqual({
    status: { in: ['pending_review', 'failed'] },
    building: { buildingAdminId: 'admin-a' },
  })
})

it('bounds month navigation by the earliest period, reaching at least the last closed month', async () => {
  db.earliest.mockResolvedValue({ year: 2020, month: 3 })
  expect(await getMonthBounds()).toEqual({ min: '2020-03', max: currentMonthKey() })
  expect(db.earliest.mock.calls[0][0].where).toEqual({
    building: { buildingAdminId: 'admin-a' },
  })
  db.earliest.mockResolvedValue(null)
  const bounds = await getMonthBounds()
  expect(bounds.min).toBe(lastClosedMonthKey())
})

it("checks each building against its own distribuidora's G1 tariff for the month", async () => {
  db.buildings.mockResolvedValue([
    { id: 'a', distribuidora: 'EDENOR', units: [], billingPeriods: [] },
    { id: 'b', distribuidora: ' edesur', units: [], billingPeriods: [] },
  ])
  db.tariffs.mockResolvedValue([{ distribuidora: 'EDESUR' }])
  const rows = await getPortfolio(2026, 10)
  expect(rows.map((row) => row.hasTariff)).toEqual([false, true])
  expect(db.tariffs).toHaveBeenCalledWith({
    where: { classification: 'G1', effectiveFrom: new Date('2026-10-01T03:00:00Z') },
    select: { distribuidora: true },
  })
})
