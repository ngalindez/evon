import { money } from '@/lib/money'
import { describe, expect, it } from 'vitest'
import { priceDailyConsumption } from './price'

const tariff = {
  id: 'october',
  effectiveFrom: new Date('2026-10-01T03:00:00Z'),
  pricePerKwh: money('272.557'),
}

describe('monthly pricing', () => {
  it('prices every day at the consumption month rate and rounds only the final amount', () => {
    const priced = priceDailyConsumption(
      [
        { date: '2026-10-01', kwh: money('0.1') },
        { date: '2026-10-31', kwh: money('0.1') },
      ],
      tariff,
    )
    expect(priced.amount.toString()).toBe('54.51')
    expect(priced.kwh.toString()).toBe('0.2')
    expect(priced.breakdown.map((day) => day.subtotal)).toEqual(['27.2557', '27.2557'])
    expect(priced.breakdown.every((day) => day.tariffId === 'october')).toBe(true)
  })

  it.each(['2026-09-30', '2026-11-01'])(
    'rejects another month (%s), without carrying rates forward',
    (date) => {
      expect(() => priceDailyConsumption([{ date, kwh: money('1') }], tariff)).toThrow(
        'No hay tarifa para el mes',
      )
    },
  )
})
