import type { BillingPeriod, PeriodStatus } from '@prisma/client'

import { prisma } from '@/infra/db/client'
import { sendPeriodReadyEmail } from '@/infra/notifications/email'
import { logger } from '@/infra/observability/logger'
import { billingPeriodWindow } from '@/lib/billing-period'
import { buildBillingLines } from '@/server/billing'
import { readBuildingCounters, readConsumptionForPeriod } from '@/server/metering'
import { generatePeriodArtifacts } from '@/server/output'

export function previousBillingMonth(now: Date): { year: number; month: number } {
  const previous = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth() - 1, 1))
  return { year: previous.getUTCFullYear(), month: previous.getUTCMonth() + 1 }
}

export function assertCanStartMonthlyClose(status: PeriodStatus): void {
  if (status !== 'open' && status !== 'failed') {
    throw new Error(`El período ${status} no se puede procesar`)
  }
}

async function claimPeriod(
  buildingId: string,
  year: number,
  month: number,
): Promise<BillingPeriod> {
  const existing = await prisma.billingPeriod.findUnique({
    where: { buildingId_year_month: { buildingId, year, month } },
  })
  if (!existing) {
    const window = billingPeriodWindow(year, month)
    return prisma.billingPeriod.create({
      data: {
        buildingId,
        year,
        month,
        status: 'processing',
        periodStart: window.from,
        periodEnd: window.to,
      },
    })
  }

  assertCanStartMonthlyClose(existing.status)
  const claimed = await prisma.billingPeriod.updateMany({
    where: { id: existing.id, status: existing.status },
    data: { status: 'processing', error: null },
  })
  if (claimed.count !== 1) throw new Error('El período ya está siendo procesado')
  return { ...existing, status: 'processing', error: null }
}

export async function runMonthlyCloseForBuilding(
  buildingId: string,
  year: number,
  month: number,
): Promise<void> {
  logger.info('billing-cycle: starting monthly close', { buildingId, year, month })
  const period = await claimPeriod(buildingId, year, month)

  try {
    await readBuildingCounters(buildingId)
    await readConsumptionForPeriod(period.id)
    await buildBillingLines(period.id)
    const artifacts = await generatePeriodArtifacts(period.id)
    await sendPeriodReadyEmail({
      to: artifacts.adminEmail,
      buildingName: artifacts.buildingName,
      periodLabel: artifacts.periodLabel,
      idempotencyKey: `period-ready-${period.id}`,
      csv: {
        filename: artifacts.csv.filename,
        content: artifacts.csv.body,
      },
    })
    await prisma.billingPeriod.update({
      where: { id: period.id },
      data: { status: 'pending_review', processedAt: new Date(), error: null },
    })
    logger.info('billing-cycle: monthly close ready for review', { buildingId, year, month })
  } catch (error) {
    await prisma.billingPeriod.update({
      where: { id: period.id },
      data: { status: 'failed', error: error instanceof Error ? error.message : String(error) },
    })
    logger.error('billing-cycle: monthly close failed', {
      buildingId,
      year,
      month,
      error: error instanceof Error ? error.message : String(error),
    })
    throw error
  }
}
