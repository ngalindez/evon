import { describe, expect, it } from 'vitest'

import { argentinaDateKey, argentinaDayStart, billingPeriodWindow } from './billing-period'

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
