import { getEnv } from '@/infra/config/env'
import { sendOpsAlert } from '@/infra/notifications/alerts'
import { logger } from '@/infra/observability/logger'
import { argentinaDateKey } from '@/lib/billing-period'
import { pollAllDevices } from '@/server/metering'
import { type NextRequest, NextResponse } from 'next/server'

// Never statically optimized — this must run at request time with the live secret.
export const dynamic = 'force-dynamic'

/**
 * Daily counter-poll cron. Vercel Cron calls this at 06:00 UTC (vercel.json) with
 * `Authorization: Bearer $CRON_SECRET`. Public HTTP, so the secret check is mandatory. Snapshots
 * every device's cumulative counter into a MeterSample; the device usage graphs feed off these.
 */
export async function GET(request: NextRequest) {
  const provided = request.headers.get('authorization')
  if (provided !== `Bearer ${getEnv().CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  logger.info('cron: poll-samples invoked')
  const result = await pollAllDevices()
  logger.info('cron: poll-samples done', result)
  if (result.failed > 0 || result.offline.length > 0) {
    await sendOpsAlert({
      key: `poll-samples-${argentinaDateKey(new Date())}`,
      subject: `Lecturas diarias: ${result.failed} sin respuesta, ${result.offline.length} desconectados`,
      lines: [
        `Se leyeron ${result.ok} de ${result.total} medidores.`,
        'Un día sin lectura se cobra igual, pero queda marcado. Si sigue sin lectura el día 1, el medidor queda fuera del cierre.',
        ...result.failures.map((f) => `Sin respuesta: ${f.providerDeviceId} (${f.error})`),
        ...result.offline.map((id) => `Desconectado en Tuya (contador posiblemente viejo): ${id}`),
      ],
    })
  }
  return NextResponse.json({
    ok: true,
    total: result.total,
    succeeded: result.ok,
    failed: result.failed,
    offline: result.offline.length,
  })
}
