vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
  getBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
}))
import { vi } from 'vitest'
import { describe, expect, it } from 'vitest'

import { canClaimPeriod, previousBillingMonth } from './billing-cycle'

describe('monthly billing cycle', () => {
  it('targets the previous calendar month across year boundaries', () => {
    expect(previousBillingMonth(new Date('2027-01-01T06:00:00Z'))).toEqual({
      year: 2026,
      month: 12,
    })
  })

  it('only claims open, failed or abandoned periods', () => {
    const now = new Date('2026-10-01T07:20:00Z')
    const updatedAt = new Date('2026-10-01T07:00:00Z')
    expect(canClaimPeriod({ status: 'open', updatedAt }, now)).toBe(true)
    expect(canClaimPeriod({ status: 'failed', updatedAt }, now)).toBe(true)
    expect(canClaimPeriod({ status: 'processing', updatedAt }, now)).toBe(true)
    expect(canClaimPeriod({ status: 'processing', updatedAt: now }, now)).toBe(false)
    expect(canClaimPeriod({ status: 'pending_review', updatedAt }, now)).toBe(false)
    expect(canClaimPeriod({ status: 'approved', updatedAt }, now)).toBe(false)
    expect(canClaimPeriod({ status: 'exported', updatedAt }, now)).toBe(false)
  })
})
