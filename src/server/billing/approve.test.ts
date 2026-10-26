vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
  getBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
}))
import { vi } from 'vitest'
import { describe, expect, it } from 'vitest'

import { ApproveError, assertCanApprove } from './approve'

describe('assertCanApprove', () => {
  it('allows only a period that finished monthly processing', () => {
    expect(() => assertCanApprove('pending_review')).not.toThrow()
    for (const status of ['open', 'processing', 'failed', 'approved', 'exported'] as const) {
      expect(() => assertCanApprove(status)).toThrow(ApproveError)
    }
  })
})
