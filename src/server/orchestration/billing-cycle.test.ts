vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
  getBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
}))
import { vi } from 'vitest'
import { describe, expect, it } from 'vitest'

import { assertCanStartMonthlyClose, previousBillingMonth } from './billing-cycle'

describe('monthly billing cycle', () => {
  it('targets the previous calendar month across year boundaries', () => {
    expect(previousBillingMonth(new Date('2027-01-01T06:00:00Z'))).toEqual({
      year: 2026,
      month: 12,
    })
  })

  it('only retries open or failed periods', () => {
    expect(() => assertCanStartMonthlyClose('open')).not.toThrow()
    expect(() => assertCanStartMonthlyClose('failed')).not.toThrow()
    expect(() => assertCanStartMonthlyClose('pending_review')).toThrow('no se puede procesar')
  })
})
