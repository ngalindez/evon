import { getEnv } from '@/infra/config/env'
import { logger } from '@/infra/observability/logger'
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
  } catch {
    logger.error('cron: sync-tariffs failed')
    return NextResponse.json(
      { error: 'No se pudieron importar las tarifas de ENRE' },
      { status: 502 },
    )
  }
}
