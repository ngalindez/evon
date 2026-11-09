import { NextRequest } from 'next/server'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { GET } from './route'

const db = vi.hoisted(() => ({ findMany: vi.fn() }))
const close = vi.hoisted(() => vi.fn())
const alert = vi.hoisted(() => vi.fn())

vi.mock('@/infra/db/client', () => ({ prisma: { building: { findMany: db.findMany } } }))
vi.mock('@/infra/config/env', () => ({ getEnv: () => ({ CRON_SECRET: 'test-secret' }) }))
vi.mock('@/infra/observability/logger', () => ({ logger: { info: vi.fn(), error: vi.fn() } }))
vi.mock('@/infra/notifications/alerts', () => ({ sendOpsAlert: alert }))
vi.mock('@/server/orchestration/billing-cycle', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/server/orchestration/billing-cycle')>()),
  runMonthlyCloseForBuilding: close,
}))

const NOW = new Date('2026-10-01T07:00:00Z')

function building(id: string, status?: string, updatedAt = new Date('2026-10-01T06:00:00Z')) {
  return { id, name: `Consorcio ${id}`, billingPeriods: status ? [{ status, updatedAt }] : [] }
}

function get(authorization = 'Bearer test-secret') {
  return GET(
    new NextRequest('http://localhost/api/cron/monthly-close', { headers: { authorization } }),
  )
}

beforeEach(() => {
  vi.resetAllMocks()
  vi.useFakeTimers({ toFake: ['Date'], now: NOW })
})
afterEach(() => vi.useRealTimers())

it('rejects unauthorized requests', async () => {
  const response = await get('Bearer wrong')
  expect(response.status).toBe(401)
  expect(close).not.toHaveBeenCalled()
})

it('closes every other building when one keeps failing', async () => {
  db.findMany.mockResolvedValue([building('bad', 'failed'), building('b'), building('c')])
  close.mockImplementation(async (id: string) => {
    if (id === 'bad') throw new Error('private-provider-detail')
  })

  const response = await get()

  expect(close.mock.calls.map(([id]) => id).sort()).toEqual(['b', 'bad', 'c'])
  expect(close).toHaveBeenCalledWith('b', 2026, 9, 'cron')
  expect(response.status).toBe(500)
  const body = await response.json()
  expect(body).toEqual({
    ok: false,
    year: 2026,
    month: 9,
    closed: ['b', 'c'],
    failed: ['bad'],
    deferred: 0,
  })
  expect(alert).toHaveBeenCalledWith(
    expect.objectContaining({
      key: 'monthly-close-2026-10-01',
      lines: expect.arrayContaining(['Consorcio bad: private-provider-detail']),
    }),
  )
})

it('reports success when nothing is due and never reprocesses finished or running periods', async () => {
  db.findMany.mockResolvedValue([
    building('review', 'pending_review'),
    building('approved', 'approved'),
    building('exported', 'exported'),
    building('running', 'processing', new Date(NOW.getTime() - 60_000)),
  ])

  const response = await get()

  expect(close).not.toHaveBeenCalled()
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ ok: true, closed: [], failed: [], deferred: 0 })
  expect(alert).not.toHaveBeenCalled()
})

it('recovers a period whose run was killed while processing', async () => {
  db.findMany.mockResolvedValue([
    building('killed', 'processing', new Date(NOW.getTime() - 16 * 60_000)),
  ])

  expect(await (await get()).json()).toMatchObject({ closed: ['killed'] })
})

it('tries untried buildings first, then the oldest retry', async () => {
  db.findMany.mockResolvedValue([
    building('retried-recently', 'failed', new Date('2026-10-01T06:00:00Z')),
    building('retried-long-ago', 'failed', new Date('2026-10-01T05:00:00Z')),
    building('claimed-only', 'open'),
    building('untried'),
  ])

  await get()

  expect(close.mock.calls.map(([id]) => id)).toEqual([
    'claimed-only',
    'untried',
    'retried-long-ago',
    'retried-recently',
  ])
})

it('stops starting buildings near the function limit and defers the rest to the next run', async () => {
  db.findMany.mockResolvedValue(Array.from({ length: 12 }, (_, index) => building(`b${index}`)))
  close.mockImplementation(async () => {
    vi.setSystemTime(new Date(NOW.getTime() + 241_000))
  })

  const response = await get()

  expect(close).toHaveBeenCalledTimes(1)
  expect(response.status).toBe(200)
  expect(await response.json()).toMatchObject({ ok: true, closed: ['b0'], deferred: 11 })
  expect(alert).toHaveBeenCalledWith(
    expect.objectContaining({
      lines: expect.arrayContaining(['11 consorcios no entraron en esta corrida.']),
    }),
  )
})
