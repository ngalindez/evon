import { money } from '@/lib/money'
import { describe, expect, it } from 'vitest'

import { priceDailyConsumption } from './price'

describe('priceDailyConsumption', () => {
  it('sums each day at the tariff effective on that day and rounds only the final total', () => {
    const priced = priceDailyConsumption(
      [
        { date: '2026-07-01', kwh: money('1.5') },
        { date: '2026-07-02', kwh: money('2') },
      ],
      [
        {
          id: 'tariff-1',
          effectiveFrom: new Date('2026-07-01T03:00:00Z'),
          pricePerKwh: money('100'),
        },
        {
          id: 'tariff-2',
          effectiveFrom: new Date('2026-07-02T03:00:00Z'),
          pricePerKwh: money('120'),
        },
      ],
    )

    expect(priced.kwh.toString()).toBe('3.5')
    expect(priced.amount.toString()).toBe('390')
    expect(priced.breakdown).toEqual([
      {
        date: '2026-07-01',
        kwh: '1.5',
        tariffId: 'tariff-1',
        pricePerKwh: '100',
        subtotal: '150',
      },
      {
        date: '2026-07-02',
        kwh: '2',
        tariffId: 'tariff-2',
        pricePerKwh: '120',
        subtotal: '240',
      },
    ])
  })

  it('rejects a day without an effective tariff', () => {
    expect(() =>
      priceDailyConsumption(
        [{ date: '2026-07-01', kwh: money('1') }],
        [
          {
            id: 'future-tariff',
            effectiveFrom: new Date('2026-07-02T00:00:00Z'),
            pricePerKwh: money('100'),
          },
        ],
      ),
    ).toThrow('No hay tarifa vigente para el 2026-07-01')
  })
})
