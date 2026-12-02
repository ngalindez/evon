import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

import { TuyaConnector } from './tuya-connector'

const jsonResponse = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'content-type': 'application/json' },
  })

describe('TuyaConnector', () => {
  beforeEach(() => {
    vi.stubEnv('DATABASE_URL', 'postgresql://example.test/evon')
    vi.stubEnv('DIRECT_URL', 'postgresql://example.test/evon')
    vi.stubEnv('AUTH_SECRET', 'test-auth-secret')
    vi.stubEnv('CRON_SECRET', 'test-cron-secret')
    vi.stubEnv('TUYA_ACCESS_KEY', 'project-access-key')
    vi.stubEnv('TUYA_SECRET_KEY', 'project-secret-key')
    vi.stubEnv('TUYA_API_BASE', 'https://tuya.example.test')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('requires an explicit online flag from the device details response', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ success: true, result: { access_token: 'token' } }))
      .mockResolvedValueOnce(jsonResponse({ success: true, result: { online: false } }))
      .mockResolvedValueOnce(jsonResponse({ success: true, result: {} }))

    const connector = new TuyaConnector()
    await connector.authenticate()
    await expect(connector.isOnline('device-1')).resolves.toBe(false)
    expect(fetchMock.mock.calls[1]?.[0]).toBe(
      'https://tuya.example.test/v1.0/iot-03/devices/device-1',
    )
    await expect(connector.isOnline('device-1')).rejects.toThrow('verificar la conexión')
  })

  it('uses the configured API base and the energy scale reported by the device', async () => {
    const fetchMock = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ success: true, result: { access_token: 'token' } }))
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          result: {
            status: [
              {
                code: 'total_forward_energy',
                type: 'Integer',
                values: JSON.stringify({ unit: 'kWh', scale: 3 }),
              },
            ],
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          result: [{ code: 'total_forward_energy', value: 1234 }],
        }),
      )

    const connector = new TuyaConnector()
    await connector.authenticate()
    const reading = await connector.readCounter('device-1')

    expect(reading.counterKwh).toBe('1.234')
    expect(reading.raw).toMatchObject({ scale: 3 })
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://tuya.example.test/v1.0/token?grant_type=1',
      'https://tuya.example.test/v1.0/devices/device-1/specifications',
      'https://tuya.example.test/v1.0/devices/device-1/status',
    ])
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: expect.objectContaining({ client_id: 'project-access-key' }),
    })
  })
})
