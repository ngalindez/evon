import { Resend } from 'resend'

import { getEnv } from '@/infra/config/env'
import { logger } from '@/infra/observability/logger'

export interface OpsAlert {
  /** Idempotency key: the same key is emailed at most once (e.g. one per cron per day). */
  key: string
  subject: string
  lines: string[]
}

const MAX_LINE_LENGTH = 500

/**
 * Email the Evon team about something that needs attention (a failed cron, an unreadable or
 * offline breaker). Never throws: an alert that cannot be sent must not break the job that raised
 * it. Without RESEND_API_KEY, EMAIL_FROM or OPS_ALERT_EMAIL it only logs.
 *
 * OPS_ALERT_EMAIL may hold several addresses separated by commas.
 */
export async function sendOpsAlert(alert: OpsAlert): Promise<void> {
  const lines = alert.lines.map((line) =>
    line.length > MAX_LINE_LENGTH ? `${line.slice(0, MAX_LINE_LENGTH)}…` : line,
  )
  logger.warn(`ops-alert: ${alert.subject}`, { lines })
  try {
    const env = getEnv()
    const to = (env.OPS_ALERT_EMAIL ?? '')
      .split(',')
      .map((address) => address.trim())
      .filter(Boolean)
    if (!env.RESEND_API_KEY || !env.EMAIL_FROM || to.length === 0) {
      logger.warn('ops-alert: email not configured, alert only logged', { key: alert.key })
      return
    }
    const result = await new Resend(env.RESEND_API_KEY).emails.send(
      {
        from: env.EMAIL_FROM,
        to,
        subject: `[Evon] ${alert.subject}`,
        text: lines.join('\n'),
      },
      { idempotencyKey: alert.key },
    )
    if (result.error) {
      logger.error('ops-alert: email rejected', { key: alert.key, error: result.error.message })
    }
  } catch (error) {
    logger.error('ops-alert: email failed', {
      key: alert.key,
      error: error instanceof Error ? error.message : String(error),
    })
  }
}
