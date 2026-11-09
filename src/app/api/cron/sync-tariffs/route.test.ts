import { NextRequest } from 'next/server'
import { beforeEach, expect, it, vi } from 'vitest'
import { GET } from './route'

const sync = vi.hoisted(() => vi.fn())
vi.mock('@/server/tariffs/sync', () => ({ syncTariffs: sync }))
vi.mock('@/infra/config/env', () => ({ getEnv: () => ({ CRON_SECRET: 'test-secret' }) }))
vi.mock('@/infra/observability/logger', () => ({ logger: { info: vi.fn(), error: vi.fn() } }))
const alert = vi.hoisted(() => vi.fn())
vi.mock('@/infra/notifications/alerts', () => ({ sendOpsAlert: alert }))
beforeEach(() => vi.resetAllMocks())

it.each([undefined, 'Bearer wrong'])(
  'rejects unauthorized requests (%s)',
  async (authorization) => {
    const response = await GET(
      new NextRequest('http://localhost/api/cron/sync-tariffs', {
        headers: authorization ? { authorization } : {},
      }),
    )
    expect(response.status).toBe(401)
    expect(sync).not.toHaveBeenCalled()
  },
)

it('returns the import count to the scheduler', async () => {
  sync.mockResolvedValue({ imported: 6 })
  const response = await GET(
    new NextRequest('http://localhost/api/cron/sync-tariffs', {
      headers: { authorization: 'Bearer test-secret' },
    }),
  )
  expect(await response.json()).toEqual({ ok: true, imported: 6 })
})

it('fails visibly when ENRE cannot be parsed, without exposing internal details', async () => {
  sync.mockRejectedValue(new Error('internal details'))
  const response = await GET(
    new NextRequest('http://localhost/api/cron/sync-tariffs', {
      headers: { authorization: 'Bearer test-secret' },
    }),
  )
  expect(response.status).toBe(502)
  expect(JSON.stringify(await response.json())).not.toContain('internal details')
  expect(alert).toHaveBeenCalledWith(
    expect.objectContaining({ lines: expect.arrayContaining(['internal details']) }),
  )
})
