import { getEnv } from '@/infra/config/env'
import { logger } from '@/infra/observability/logger'
import { previousBillingMonth } from '@/server/orchestration/billing-cycle'
import { closeDueBuildings } from '@/server/orchestration/monthly-close-queue'
import { type NextRequest, NextResponse } from 'next/server'

// Never statically optimized — this must run at request time with the live secret.
export const dynamic = 'force-dynamic'
export const maxDuration = 300

// Leaves a minute of maxDuration for the closes already in flight.
const START_CUTOFF_MS = 240_000

/**
 * The daily invocation closes every due building of the previous month, and later invocations
 * pick up what failed or did not fit. This endpoint is public HTTP, so the Vercel Cron bearer
 * secret is mandatory.
 */
export async function GET(request: NextRequest) {
  const provided = request.headers.get('authorization')
  if (provided !== `Bearer ${getEnv().CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  logger.info('cron: monthly-close invoked')

  const target = previousBillingMonth(new Date())
  const run = await closeDueBuildings(target.year, target.month, Date.now() + START_CUTOFF_MS)
  logger.info('cron: monthly-close done', run)
  const ok = run.failed.length === 0
  return NextResponse.json({ ok, ...target, ...run }, { status: ok ? 200 : 500 })
}
