vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
  getBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
}))
import { vi } from 'vitest'
import { describe, expect, it } from 'vitest'
import { UnapproveError, assertCanDiscard, assertCanUnapprove } from './unapprove'

describe('assertCanUnapprove', () => {
  it('allows undo from approved', () => {
    expect(() => assertCanUnapprove('approved')).not.toThrow()
  })

  it('refuses undo once exported', () => {
    expect(() => assertCanUnapprove('exported')).toThrow(UnapproveError)
    expect(() => assertCanUnapprove('exported')).toThrow(/exportado/)
  })

  it('refuses undo when the period is not approved', () => {
    for (const status of ['open', 'processing', 'pending_review', 'failed'] as const) {
      expect(() => assertCanUnapprove(status)).toThrow(UnapproveError)
    }
  })
})

describe('assertCanDiscard', () => {
  const partial = {
    year: 2026,
    month: 9,
    periodStart: new Date('2026-09-01T03:00:00Z'),
    periodEnd: new Date('2026-09-15T03:00:00Z'),
  }
  const sameDay = new Date('2026-09-15T12:00:00Z')

  it('allows discarding the approved partial that covers the days available today', () => {
    expect(() => assertCanDiscard({ ...partial, status: 'approved' }, sameDay)).not.toThrow()
  })

  it('refuses a partial that a later day has left behind', () => {
    expect(() =>
      assertCanDiscard({ ...partial, status: 'approved' }, new Date('2026-09-16T12:00:00Z')),
    ).toThrow(UnapproveError)
  })

  it('refuses full months and periods that are not approved', () => {
    const full = { ...partial, periodEnd: new Date('2026-10-01T03:00:00Z') }
    expect(() =>
      assertCanDiscard({ ...full, status: 'approved' }, new Date('2026-10-02T12:00:00Z')),
    ).toThrow(UnapproveError)
    for (const status of ['pending_review', 'exported', 'processing', 'failed'] as const) {
      expect(() => assertCanDiscard({ ...partial, status }, sameDay)).toThrow(UnapproveError)
    }
  })
})
