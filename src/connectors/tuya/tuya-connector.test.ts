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
      .mockResolvedValueOnce(
        jsonResponse({ success: true, result: { online: true, update_time: 1793000000 } }),
      )

    const connector = new TuyaConnector()
    await connector.authenticate()
    const reading = await connector.readCounter('device-1')

    expect(reading.counterKwh).toBe('1.234')
    expect(reading.online).toBe(true)
    expect(reading.raw).toMatchObject({
      scale: 3,
      device: { online: true, updateTime: 1793000000 },
    })
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      'https://tuya.example.test/v1.0/token?grant_type=1',
      'https://tuya.example.test/v1.0/devices/device-1/specifications',
      'https://tuya.example.test/v1.0/devices/device-1/status',
      'https://tuya.example.test/v1.0/devices/device-1',
    ])
    expect(fetchMock.mock.calls[0]?.[1]).toMatchObject({
      headers: expect.objectContaining({ client_id: 'project-access-key' }),
    })
  })

  it('keeps the last counter of an offline breaker but flags it', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(jsonResponse({ success: true, result: { access_token: 'token' } }))
      .mockResolvedValueOnce(
        jsonResponse({
          success: true,
          result: {
            status: [{ code: 'total_forward_energy', values: JSON.stringify({ scale: 2 }) }],
          },
        }),
      )
      .mockResolvedValueOnce(
        jsonResponse({ success: true, result: [{ code: 'total_forward_energy', value: 136075 }] }),
      )
      .mockResolvedValueOnce(jsonResponse({ success: true, result: { online: false } }))

    const connector = new TuyaConnector()
    await connector.authenticate()
    const reading = await connector.readCounter('device-1')

    expect(reading).toMatchObject({ counterKwh: '1360.75', online: false })
    expect(reading.raw).toMatchObject({ device: { online: false, updateTime: null } })
  })
})
