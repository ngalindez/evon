vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
  getBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
}))
import { money } from '@/lib/money'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({
  periodFindUnique: vi.fn(),
  buildingFindUnique: vi.fn(),
  deviceFindMany: vi.fn(),
  unitFindMany: vi.fn(),
  tariffFindUnique: vi.fn(),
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
    tariff: { findUnique: db.tariffFindUnique },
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
    db.tariffFindUnique.mockResolvedValue({
      id: 'tariff-1',
      effectiveFrom: period.periodStart,
      pricePerKwh: money('100'),
    })

    await buildBillingLines(period.id)

    expect(db.tariffFindUnique).toHaveBeenCalledWith({
      where: {
        distribuidora_classification_effectiveFrom: {
          distribuidora: 'EDENOR',
          classification: 'G1',
          effectiveFrom: period.periodStart,
        },
      },
    })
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
    db.tariffFindUnique.mockResolvedValue({
      id: 'tariff-1',
      effectiveFrom: period.periodStart,
      pricePerKwh: money('100'),
    })

    await buildBillingLines(period.id)

    expect(db.lineCreateMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({ unitId: 'unit-1', kwh: '5', amount: '500', detail: null }),
        expect.objectContaining({
          unitId: 'unit-2',
          kwh: '0',
          amount: '0',
          detail: 'tuya-2 sin cobrar: Falta la lectura de cierre del 2026-07-03',
        }),
      ],
    })
  })

  it('blocks a missing monthly tariff even with no devices or consumption', async () => {
    db.unitFindMany.mockResolvedValue([])
    db.deviceFindMany.mockResolvedValue([])
    db.tariffFindUnique.mockResolvedValue(null)
    await expect(buildBillingLines(period.id)).rejects.toThrow(
      'No hay tarifa EDENOR G1 para 7/2026',
    )
    expect(db.lineDeleteMany).not.toHaveBeenCalled()
    expect(db.lineCreateMany).not.toHaveBeenCalled()
  })

  it('omits only the device whose counter decreased', async () => {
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
      devices[0],
    ])

    const { consumptions, omitted } = await derivePeriodConsumption(period)

    expect(omitted).toEqual([
      {
        deviceId: 'device-1',
        providerDeviceId: 'tuya-1',
        reason: 'El contador retrocedió el 2026-07-01',
      },
    ])
    expect(consumptions.map((consumption) => consumption.deviceId)).toEqual(['device-1'])
  })

  it('bills a grouped interval and flags it on the line', async () => {
    db.unitFindMany.mockResolvedValue([
      {
        id: 'unit-1',
        label: '1 A',
        meterDevices: [{ id: 'device-1', providerDeviceId: 'tuya-1' }],
      },
    ])
    db.deviceFindMany.mockResolvedValue([
      { id: 'device-1', providerDeviceId: 'tuya-1', samples: [samples[0], samples[2]] },
    ])
    db.tariffFindUnique.mockResolvedValue({
      id: 'tariff-1',
      effectiveFrom: period.periodStart,
      pricePerKwh: money('100'),
    })

    await buildBillingLines(period.id)

    expect(db.lineCreateMany).toHaveBeenCalledWith({
      data: [
        expect.objectContaining({
          unitId: 'unit-1',
          kwh: '5',
          amount: '500',
          detail: 'tuya-1: consumo agrupado del 2026-07-01 al 2026-07-02 por lecturas faltantes',
        }),
      ],
    })
  })

  it('shows persisted charges and separates unbilled devices from grouped days in the review', async () => {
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
            detail:
              'tuya-2 sin cobrar: Falta la lectura de cierre del 2026-07-03. tuya-1: consumo agrupado del 2026-07-01 al 2026-07-02 por lecturas faltantes',
          },
        ],
      },
    ])
    const review = await getPeriodReview('building-1', { year: 2026, month: 7 })
    expect(review.rows[0].devices).toEqual([
      {
        id: 'device-1',
        providerDeviceId: 'tuya-1',
      },
      {
        id: 'device-2',
        providerDeviceId: 'tuya-2',
      },
    ])
    expect(review.rows[0].notes).toEqual({
      unbilled: ['tuya-2 sin cobrar: Falta la lectura de cierre del 2026-07-03'],
      grouped: ['tuya-1: consumo agrupado del 2026-07-01 al 2026-07-02 por lecturas faltantes'],
    })
    expect(review.rows[0]).toMatchObject({ kwh: '5', amount: '500' })
    expect(review.totals).toEqual({ kwh: '5', amount: '500' })
    expect(db.deviceFindMany).not.toHaveBeenCalled()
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
