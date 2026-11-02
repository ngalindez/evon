import type { BillingPeriod } from '@prisma/client'

import { prisma } from '@/infra/db/client'
import { logger } from '@/infra/observability/logger'
import { billingPeriodWindow } from '@/lib/billing-period'
import { canClaimPeriod, runMonthlyCloseForBuilding } from './billing-cycle'

// ponytail: one invocation closes ~60 buildings a day (estimate); fan out per building past that.
const CONCURRENCY = 5

export type MonthlyCloseRun = { closed: string[]; failed: string[]; deferred: number }

function lastAttempt(period?: Pick<BillingPeriod, 'status' | 'updatedAt'>): number {
  return period && period.status !== 'open' ? period.updatedAt.getTime() : 0
}

export async function closeDueBuildings(
  year: number,
  month: number,
  startCutoff: number,
): Promise<MonthlyCloseRun> {
  const window = billingPeriodWindow(year, month)
  const buildings = await prisma.building.findMany({
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      billingPeriods: {
        where: { periodStart: window.from, periodEnd: window.to },
        select: { status: true, updatedAt: true },
        take: 1,
      },
    },
  })
  const now = new Date()
  const queue = buildings
    .filter(({ billingPeriods: [period] }) => !period || canClaimPeriod(period, now))
    .sort((a, b) => lastAttempt(a.billingPeriods[0]) - lastAttempt(b.billingPeriods[0]))
    .map(({ id }) => id)

  const run: MonthlyCloseRun = { closed: [], failed: [], deferred: 0 }
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (Date.now() < startCutoff) {
        const buildingId = queue.shift()
        if (!buildingId) return
        try {
          await runMonthlyCloseForBuilding(buildingId, year, month, 'cron')
          run.closed.push(buildingId)
        } catch (error) {
          run.failed.push(buildingId)
          logger.error('monthly-close: building failed', {
            buildingId,
            error: error instanceof Error ? error.message : String(error),
          })
        }
      }
    }),
  )
  run.deferred = queue.length
  return run
}
