import { getEnv } from '@/infra/config/env'
import { sendOpsAlert } from '@/infra/notifications/alerts'
import { logger } from '@/infra/observability/logger'
import { argentinaDateKey } from '@/lib/billing-period'
import { syncTariffs } from '@/server/tariffs/sync'
import { type NextRequest, NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(request: NextRequest) {
  if (request.headers.get('authorization') !== `Bearer ${getEnv().CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }
  try {
    const result = await syncTariffs()
    logger.info('cron: sync-tariffs done', result)
    return NextResponse.json({ ok: true, ...result })
  } catch (err) {
    const error = err instanceof Error ? err.message : String(err)
    logger.error('cron: sync-tariffs failed', { error })
    await sendOpsAlert({
      key: `sync-tariffs-${argentinaDateKey(new Date())}`,
      subject: 'No se pudieron importar las tarifas de ENRE',
      lines: [
        error,
        'Sin la tarifa del mes no se puede cerrar. Revisá el sitio de ENRE y la tabla tariffs; el cron reintenta mañana.',
      ],
    })
    return NextResponse.json(
      { error: 'No se pudieron importar las tarifas de ENRE' },
      { status: 502 },
    )
  }
}
