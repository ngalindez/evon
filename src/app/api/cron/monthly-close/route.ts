import { getEnv } from '@/infra/config/env'
import { prisma } from '@/infra/db/client'
import { logger } from '@/infra/observability/logger'
import { billingPeriodWindow } from '@/lib/billing-period'
import {
  previousBillingMonth,
  runMonthlyCloseForBuilding,
} from '@/server/orchestration/billing-cycle'
import { type NextRequest, NextResponse } from 'next/server'

// Never statically optimized — this must run at request time with the live secret.
export const dynamic = 'force-dynamic'

/**
 * The daily invocation drains one previous-month building at a time. This endpoint is public
 * HTTP, so the Vercel Cron bearer secret is mandatory.
 */
export async function GET(request: NextRequest) {
  const provided = request.headers.get('authorization')
  if (provided !== `Bearer ${getEnv().CRON_SECRET}`) {
    return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  }

  logger.info('cron: monthly-close invoked')

  const target = previousBillingMonth(new Date())
  const window = billingPeriodWindow(target.year, target.month)
  const buildings = await prisma.building.findMany({
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      billingPeriods: {
        where: { periodStart: window.from, periodEnd: window.to },
        select: { status: true },
        take: 1,
      },
    },
  })
  const building = buildings.find(({ billingPeriods }) => {
    const status = billingPeriods[0]?.status
    return status == null || status === 'open' || status === 'failed'
  })
  if (!building) return NextResponse.json({ ok: true, processed: 0, ...target })

  await runMonthlyCloseForBuilding(building.id, target.year, target.month, 'cron')
  return NextResponse.json({ ok: true, processed: 1, buildingId: building.id, ...target })
}
