import { money } from '@/lib/money'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  periodFindUnique: vi.fn(),
  buildingFindUnique: vi.fn(),
  deviceFindMany: vi.fn(),
  unitFindMany: vi.fn(),
  tariffFindMany: vi.fn(),
  lineFindMany: vi.fn(),
  lineDeleteMany: vi.fn(),
  lineCreateMany: vi.fn(),
  transaction: vi.fn(),
}))

vi.mock('@/infra/db/client', () => ({
  prisma: {
    billingPeriod: { findUnique: db.periodFindUnique, findFirst: db.periodFindUnique },
    building: { findUnique: db.buildingFindUnique },
    meterDevice: { findMany: db.deviceFindMany },
    unit: { findMany: db.unitFindMany },
    tariff: { findMany: db.tariffFindMany },
    billingLine: {
      findMany: db.lineFindMany,
      deleteMany: db.lineDeleteMany,
      createMany: db.lineCreateMany,
    },
    $transaction: db.transaction,
  },
}))

import { derivePeriodConsumption } from '../metering'
import { buildBillingLines } from './index'
import { getPeriodReview } from './review'
import { getDashboardSummary } from './summary'

const period = {
  id: 'period-1',
  buildingId: 'building-1',
  building: { distribuidora: 'EDESUR' },
  year: 2026,
  month: 7,
  status: 'pending_review',
  periodStart: new Date('2026-07-01T03:00:00Z'),
  periodEnd: new Date('2026-07-03T03:00:00Z'),
}
const samples = [
  { counterKwh: money('10'), readAt: new Date('2026-07-01T06:00:00Z') },
  { counterKwh: money('12.5'), readAt: new Date('2026-07-02T06:00:00Z') },
  { counterKwh: money('15'), readAt: new Date('2026-07-03T06:00:00Z') },
]
const devices = [
  { id: 'device-1', providerDeviceId: 'tuya-1', samples },
  { id: 'device-2', providerDeviceId: 'tuya-2', samples: samples.slice(0, 1) },
]

describe('sample-derived billing', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    db.periodFindUnique.mockResolvedValue(period)
  })

  it('derives consumption at close time and writes priced billing lines', async () => {
    db.unitFindMany.mockResolvedValue([
      { id: 'unit-1', label: '1 A', meterDevices: [{ id: 'device-1' }] },
    ])
    db.deviceFindMany.mockResolvedValue(devices.slice(0, 1))
    db.tariffFindMany.mockResolvedValue([
      { id: 'tariff-1', effectiveFrom: period.periodStart, pricePerKwh: money('100') },
    ])

    await buildBillingLines(period.id)

    expect(db.lineCreateMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          periodId: period.id,
          unitId: 'unit-1',
          kwh: '5',
          amount: '500',
        }),
      ],
    })
  })

  it('writes a zero line for a device with missing readings instead of failing the rollup', async () => {
    db.unitFindMany.mockResolvedValue([
      {
        id: 'unit-1',
        label: '1 A',
        meterDevices: [{ id: 'device-1', providerDeviceId: 'tuya-1' }],
      },
      {
        id: 'unit-2',
        label: '2 A',
        meterDevices: [{ id: 'device-2', providerDeviceId: 'tuya-2' }],
      },
    ])
    db.deviceFindMany.mockResolvedValue(devices)
    db.tariffFindMany.mockResolvedValue([
      { id: 'tariff-1', effectiveFrom: period.periodStart, pricePerKwh: money('100') },
    ])

    await buildBillingLines(period.id)

    expect(db.lineCreateMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ unitId: 'unit-1', kwh: '5', amount: '500', detail: null }),
        expect.objectContaining({
          unitId: 'unit-2',
          kwh: '0',
          amount: '0',
          detail: 'Lecturas incompletas: tuya-2',
        }),
      ],
    })
  })

  it('does not suppress counter regressions as incomplete readings', async () => {
    db.deviceFindMany.mockResolvedValue([
      {
        id: 'device-1',
        providerDeviceId: 'tuya-1',
        samples: [
          { counterKwh: money('10'), readAt: new Date('2026-07-01T06:00:00Z') },
          { counterKwh: money('2'), readAt: new Date('2026-07-02T06:00:00Z') },
          { counterKwh: money('3'), readAt: new Date('2026-07-03T06:00:00Z') },
        ],
      },
    ])

    await expect(
      derivePeriodConsumption(period, { errorPolicy: 'omit-missing-readings' }),
    ).rejects.toThrow('tuya-1: El contador retrocedió el 2026-07-01')
  })

  it('uses the same derivation for dashboard and review, omitting incomplete devices', async () => {
    db.deviceFindMany
      .mockResolvedValueOnce(
        devices.map((device, index) => ({
          ...device,
          unit: { label: `${index + 1} A` },
          samples: device.samples.slice(-1),
        })),
      )
      .mockResolvedValueOnce(devices)
    db.lineFindMany.mockResolvedValue([{ kwh: money('5'), amount: money('500') }])

    const summary = await getDashboardSummary('building-1', { year: 2026, month: 7 })
    expect(summary.rows.map((row) => row.kwh?.toString() ?? null)).toEqual(['5', null])
    expect(summary.rows[0].counterStart?.toString()).toBe('10')
    expect(summary.rows[0].counterEnd?.toString()).toBe('15')
    expect(summary.totals).toMatchObject({ read: 1, total: 2, missing: 1 })

    db.buildingFindUnique.mockResolvedValue({
      id: 'building-1',
      name: 'Demo',
      distribuidora: 'EDESUR',
    })
    db.unitFindMany.mockResolvedValue([
      {
        id: 'unit-1',
        label: '1 A',
        meterDevices: devices.map(({ id, providerDeviceId }) => ({ id, providerDeviceId })),
        billingLines: [
          {
            kwh: money('5'),
            amount: money('500'),
            pricingBreakdown: [],
            detail: 'Lecturas incompletas: tuya-2',
          },
        ],
      },
    ])
    db.deviceFindMany.mockResolvedValue(devices)

    const review = await getPeriodReview('building-1', { year: 2026, month: 7 })
    expect(review.rows[0].devices).toEqual([
      {
        id: 'device-1',
        providerDeviceId: 'tuya-1',
        kwh: '5',
        counterStart: '10',
        counterEnd: '15',
      },
      {
        id: 'device-2',
        providerDeviceId: 'tuya-2',
        kwh: null,
        counterStart: null,
        counterEnd: null,
      },
    ])
    expect(review.rows[0].warning).toBe('Lecturas incompletas: tuya-2')
  })

  it('returns an unclosed review when the selected period does not exist', async () => {
    db.periodFindUnique.mockResolvedValue(null)
    db.buildingFindUnique.mockResolvedValue({
      id: 'building-1',
      name: 'Demo',
      distribuidora: 'EDESUR',
    })
    db.unitFindMany.mockResolvedValue([
      {
        id: 'unit-1',
        label: '1 A',
        meterDevices: [{ id: 'device-1', providerDeviceId: 'tuya-1' }],
      },
    ])

    const review = await getPeriodReview('building-1', { year: 2026, month: 8 })

    expect(review).toMatchObject({
      period: null,
      rows: [{ unitId: 'unit-1', kwh: null, amount: null, dailyBreakdown: [] }],
    })
  })
})
