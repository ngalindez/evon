vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
}))
import { beforeEach, describe, expect, it, vi } from 'vitest'

const db = vi.hoisted(() => ({ findMany: vi.fn(), create: vi.fn() }))
const cloud = vi.hoisted(() => ({ readCounter: vi.fn() }))

vi.mock('@/infra/db/client', () => ({
  prisma: { meterDevice: { findMany: db.findMany }, meterSample: { create: db.create } },
}))
vi.mock('@/connectors/tuya/tuya-connector', () => ({
  TuyaConnector: class {
    authenticate = vi.fn()
    readCounter = cloud.readCounter
  },
}))

import { readBuildingCounters } from './index'

describe('readBuildingCounters', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    db.create.mockImplementation(async ({ data }) => ({ id: 'sample', ...data }))
  })

  it('keeps closing the building when one breaker cannot be read, and reports offline ones', async () => {
    db.findMany.mockResolvedValue([
      { id: 'd1', providerDeviceId: 'tuya-ok' },
      { id: 'd2', providerDeviceId: 'tuya-down' },
      { id: 'd3', providerDeviceId: 'tuya-offline' },
    ])
    cloud.readCounter.mockImplementation(async (id: string) => {
      if (id === 'tuya-down') throw new Error('Tuya HTTP 504 Gateway Timeout')
      return { counterKwh: '1', readAt: new Date(), online: id !== 'tuya-offline', raw: {} }
    })

    const report = await readBuildingCounters('building-1')

    expect(report).toEqual({
      total: 3,
      ok: 2,
      failed: 1,
      failures: [{ providerDeviceId: 'tuya-down', error: 'Tuya HTTP 504 Gateway Timeout' }],
      offline: ['tuya-offline'],
    })
    expect(db.create).toHaveBeenCalledTimes(2)
  })
})
