vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
  getBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
}))
import { beforeEach, describe, expect, it, vi } from 'vitest'

const meterDeviceCreate = vi.hoisted(() => vi.fn())

vi.mock('@/infra/db/client', () => ({
  prisma: {
    meterDevice: { create: meterDeviceCreate },
    meterDeviceRegistration: {
      findFirst: vi.fn(async () => ({ providerDeviceId: 'tuya-device-1' })),
    },
  },
}))

import { createMeterDevice, deriveStatus } from './index'

describe('createMeterDevice', () => {
  beforeEach(() => meterDeviceCreate.mockReset())

  it('creates a Tuya device without a cloud connection', async () => {
    const input = { unitId: 'unit-1', providerDeviceId: 'tuya-device-1', label: null }
    meterDeviceCreate.mockResolvedValue({ id: 'device-1', ...input })

    await createMeterDevice(input)

    expect(meterDeviceCreate).toHaveBeenCalledWith({
      data: {
        providerDeviceId: input.providerDeviceId,
        label: null,
        unit: { connect: { id: input.unitId, building: { buildingAdminId: 'admin-a' } } },
      },
    })
  })
})

describe('deriveStatus', () => {
  const now = new Date('2026-11-09T12:00:00Z')
  const hoursAgo = (hours: number) => new Date(now.getTime() - hours * 60 * 60 * 1000)

  it('ages a reading from recent to overdue to stale', () => {
    expect(deriveStatus(hoursAgo(2), now)).toBe('online')
    expect(deriveStatus(hoursAgo(48), now)).toBe('idle')
    expect(deriveStatus(hoursAgo(24 * 8), now)).toBe('offline')
    expect(deriveStatus(null, now)).toBe('offline')
  })

  it('marks a fresh reading of a breaker reported offline as disconnected', () => {
    expect(deriveStatus(hoursAgo(2), now, { device: { online: false } })).toBe('disconnected')
    expect(deriveStatus(hoursAgo(2), now, { device: { online: true } })).toBe('online')
    expect(deriveStatus(hoursAgo(2), now, { source: 'seed' })).toBe('online')
  })
})
