import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const send = vi.hoisted(() => vi.fn())
vi.mock('resend', () => ({
  Resend: class {
    emails = { send }
  },
}))

const alert = { key: 'poll-samples-2026-11-09', subject: 'Lecturas diarias', lines: ['x'] }

describe('sendOpsAlert', () => {
  beforeEach(() => {
    vi.resetModules()
    send.mockReset()
    vi.spyOn(console, 'warn').mockImplementation(() => {})
    vi.spyOn(console, 'error').mockImplementation(() => {})
    vi.stubEnv('DATABASE_URL', 'postgresql://example.test/evon')
    vi.stubEnv('DIRECT_URL', 'postgresql://example.test/evon')
    vi.stubEnv('AUTH_SECRET', 'secret')
    vi.stubEnv('CRON_SECRET', 'secret')
    vi.stubEnv('TUYA_ACCESS_KEY', 'key')
    vi.stubEnv('TUYA_SECRET_KEY', 'secret')
    vi.stubEnv('TUYA_API_BASE', 'https://tuya.example.test')
    vi.stubEnv('RESEND_API_KEY', 're_test')
    vi.stubEnv('EMAIL_FROM', 'Evon <noreply@example.test>')
  })

  afterEach(() => {
    vi.unstubAllEnvs()
    vi.restoreAllMocks()
  })

  it('emails every team address once per key', async () => {
    vi.stubEnv('OPS_ALERT_EMAIL', 'ops@example.test, oncall@example.test')
    const { sendOpsAlert } = await import('./alerts')
    send.mockResolvedValue({ data: { id: 'email' }, error: null })
    await sendOpsAlert(alert)
    expect(send).toHaveBeenCalledWith(
      {
        from: 'Evon <noreply@example.test>',
        to: ['ops@example.test', 'oncall@example.test'],
        subject: '[Evon] Lecturas diarias',
        text: 'x',
      },
      { idempotencyKey: alert.key },
    )
  })

  it('only logs when no team address is configured', async () => {
    vi.stubEnv('OPS_ALERT_EMAIL', '')
    const { sendOpsAlert } = await import('./alerts')
    await sendOpsAlert(alert)
    expect(send).not.toHaveBeenCalled()
  })

  it('never throws, even when the email provider fails', async () => {
    vi.stubEnv('OPS_ALERT_EMAIL', 'ops@example.test')
    const { sendOpsAlert } = await import('./alerts')
    send.mockRejectedValue(new Error('network down'))
    await expect(sendOpsAlert(alert)).resolves.toBeUndefined()
    send.mockResolvedValue({ data: null, error: { message: 'domain not verified' } })
    await expect(sendOpsAlert(alert)).resolves.toBeUndefined()
  })
})
