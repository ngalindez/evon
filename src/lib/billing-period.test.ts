import { describe, expect, it } from 'vitest'

import {
  argentinaDateKey,
  argentinaDayStart,
  availableBillingWindow,
  billingCoverage,
  billingPeriodWindow,
  isFullBillingPeriod,
} from './billing-period'

describe('billingPeriodWindow', () => {
  it('uses Argentina midnight boundaries', () => {
    expect(billingPeriodWindow(2026, 7)).toEqual({
      from: new Date('2026-07-01T03:00:00.000Z'),
      to: new Date('2026-08-01T03:00:00.000Z'),
    })
  })

  it('maps UTC instants and tariff dates to the same Argentina day', () => {
    expect(argentinaDateKey(new Date('2026-07-02T02:59:59Z'))).toBe('2026-07-01')
    expect(argentinaDayStart('2026-07-02')).toEqual(new Date('2026-07-02T03:00:00Z'))
  })
})

describe('availableBillingWindow', () => {
  const now = new Date('2026-09-15T12:00:00Z')
  it('includes only completed Argentina days of the current month', () => {
    const window = availableBillingWindow(2026, 9, now)
    expect(window).toEqual({
      from: new Date('2026-09-01T03:00:00Z'),
      to: new Date('2026-09-15T03:00:00Z'),
    })
    const period = { year: 2026, month: 9, periodStart: window.from, periodEnd: window.to }
    expect(billingCoverage(period)).toBe('2026-09-01 al 2026-09-14')
    expect(isFullBillingPeriod(period)).toBe(false)
  })
  it('includes a complete past month and rejects future or empty windows', () => {
    expect(availableBillingWindow(2026, 8, now)).toEqual(billingPeriodWindow(2026, 8))
    expect(() => availableBillingWindow(2026, 10, now)).toThrow('días completos')
    expect(() => availableBillingWindow(2026, 9, new Date('2026-09-01T12:00:00Z'))).toThrow(
      'días completos',
    )
    expect(() => availableBillingWindow(2026, 13, now)).toThrow('Mes inválido')
  })
  it('uses local dates before UTC midnight has reached Argentina', () => {
    expect(availableBillingWindow(2026, 8, new Date('2026-09-01T02:00:00Z')).to).toEqual(
      new Date('2026-08-31T03:00:00Z'),
    )
  })
})
