import type { BillingPeriod } from '@prisma/client'

import { prisma } from '@/infra/db/client'
import { logger } from '@/infra/observability/logger'
import { billingPeriodWindow } from '@/lib/billing-period'
import { canClaimPeriod, runMonthlyCloseForBuilding } from './billing-cycle'

// ponytail: one invocation closes ~60 buildings a day (estimate); fan out per building past that.
const CONCURRENCY = 5

function lastAttempt(period?: Pick<BillingPeriod, 'status' | 'updatedAt'>): number {
  return period && period.status !== 'open' ? period.updatedAt.getTime() : 0
}

export async function closeDueBuildings(
  year: number,
  month: number,
  startCutoff: number,
): Promise<{
  closed: string[]
  failed: string[]
  /** Why each failed building failed: the real cause, for logs and the team alert. */
  errors: { buildingId: string; buildingName: string; error: string }[]
  deferred: number
}> {
  const window = billingPeriodWindow(year, month)
  const buildings = await prisma.building.findMany({
    orderBy: { createdAt: 'asc' },
    select: {
      id: true,
      name: true,
      billingPeriods: {
        where: { periodStart: window.from, periodEnd: window.to },
        select: { status: true, updatedAt: true },
        take: 1,
      },
    },
  })
  const names = new Map(buildings.map((building) => [building.id, building.name]))
  const now = new Date()
  const queue = buildings
    .map(({ id, billingPeriods: [period] }) => ({ id, period }))
    .filter(({ period }) => !period || canClaimPeriod(period, now))
    .sort((a, b) => lastAttempt(a.period) - lastAttempt(b.period))
    .map(({ id }) => id)

  const closed: string[] = []
  const failed: string[] = []
  const errors: { buildingId: string; buildingName: string; error: string }[] = []
  await Promise.all(
    Array.from({ length: CONCURRENCY }, async () => {
      while (Date.now() < startCutoff) {
        const buildingId = queue.shift()
        if (!buildingId) return
        try {
          await runMonthlyCloseForBuilding(buildingId, year, month, 'cron')
          closed.push(buildingId)
        } catch (error) {
          const reason =
            error instanceof Error
              ? typeof error.cause === 'string'
                ? error.cause
                : error.message
              : String(error)
          failed.push(buildingId)
          errors.push({
            buildingId,
            buildingName: names.get(buildingId) ?? buildingId,
            error: reason,
          })
          logger.error('monthly-close: building failed', { buildingId, error: reason })
        }
      }
    }),
  )
  return { closed, failed, errors, deferred: queue.length }
}
