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

import { createMeterDevice } from './index'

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
