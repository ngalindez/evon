import { getBuilding } from '@/server/catalog'
import { type BillingPeriod, type PeriodStatus, Prisma } from '@prisma/client'

import { prisma } from '@/infra/db/client'
import { sendPeriodReadyEmail } from '@/infra/notifications/email'
import { logger } from '@/infra/observability/logger'
import {
  BillingPeriodError,
  argentinaClock,
  availableBillingWindow,
  billingPeriodWindow,
} from '@/lib/billing-period'
import type { ConsumptionWindow } from '@/lib/types'
import { buildBillingLines } from '@/server/billing'
import { readBuildingCounters } from '@/server/metering'
import { generatePeriodArtifacts } from '@/server/output'

export function previousBillingMonth(now: Date): { year: number; month: number } {
  const local = argentinaClock(now)
  const previous = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 1, 1))
  return { year: previous.getUTCFullYear(), month: previous.getUTCMonth() + 1 }
}

export function assertCanStartMonthlyClose(status: PeriodStatus): void {
  if (status !== 'open' && status !== 'failed') {
    throw new BillingPeriodError(`El período ${status} no se puede procesar`)
  }
}

async function claimPeriod(
  buildingId: string,
  year: number,
  month: number,
  window: ConsumptionWindow,
): Promise<BillingPeriod> {
  const where = {
    buildingId_periodStart_periodEnd: {
      buildingId,
      periodStart: window.from,
      periodEnd: window.to,
    },
  }
  let existing: BillingPeriod
  try {
    existing = await prisma.billingPeriod.upsert({
      where,
      update: {},
      create: {
        buildingId,
        year,
        month,
        status: 'open',
        periodStart: window.from,
        periodEnd: window.to,
      },
    })
  } catch (error) {
    if (!(error instanceof Prisma.PrismaClientKnownRequestError) || error.code !== 'P2002')
      throw error
    existing = await prisma.billingPeriod.findUniqueOrThrow({ where })
  }

  if (
    existing.status === 'approved' ||
    existing.status === 'exported' ||
    existing.status === 'pending_review'
  )
    return existing
  assertCanStartMonthlyClose(existing.status)
  const claimed = await prisma.billingPeriod.updateMany({
    where: { id: existing.id, status: existing.status },
    data: { status: 'processing', error: null },
  })
  if (claimed.count !== 1) throw new BillingPeriodError('El período ya está siendo procesado')
  return { ...existing, status: 'processing', error: null }
}

export async function runMonthlyCloseForBuilding(
  buildingId: string,
  year: number,
  month: number,
  trigger: 'admin' | 'cron',
): Promise<BillingPeriod> {
  if (trigger === 'admin' && !(await getBuilding(buildingId)))
    throw new BillingPeriodError('Consorcio no encontrado')
  const now = new Date()
  const window = availableBillingWindow(year, month, now)
  if (trigger === 'cron' && window.to.getTime() !== billingPeriodWindow(year, month).to.getTime()) {
    throw new BillingPeriodError('El cierre automático requiere un mes completo')
  }
  logger.info('billing-cycle: starting monthly close', { buildingId, year, month })
  const period = await claimPeriod(buildingId, year, month, window)
  if (period.status !== 'processing') return period

  try {
    if (trigger === 'cron') await readBuildingCounters(buildingId)
    await buildBillingLines(period.id)
    if (trigger === 'cron') {
      const artifacts = await generatePeriodArtifacts(period.id)
      await sendPeriodReadyEmail({
        to: artifacts.adminEmail,
        buildingName: artifacts.buildingName,
        periodLabel: artifacts.periodLabel,
        approved: false,
        idempotencyKey: `period-ready-${period.id}`,
        csv: {
          filename: artifacts.csv.filename,
          content: artifacts.csv.body,
        },
      })
    }
    const completedAt = new Date()
    const completed = await prisma.billingPeriod.update({
      where: { id: period.id },
      data: {
        status: trigger === 'admin' ? 'approved' : 'pending_review',
        processedAt: completedAt,
        approvedAt: trigger === 'admin' ? completedAt : null,
        error: null,
      },
    })
    logger.info('billing-cycle: rollup complete', {
      buildingId,
      year,
      month,
      status: completed.status,
    })
    return completed
  } catch (error) {
    const message =
      error instanceof BillingPeriodError
        ? error.message
        : 'No se pudo completar el cierre. Revisá la conexión de los dispositivos y la configuración de los servicios.'
    await prisma.billingPeriod.update({
      where: { id: period.id },
      data: { status: 'failed', error: message },
    })
    logger.error('billing-cycle: monthly close failed', {
      buildingId,
      year,
      month,
      error: message,
    })
    throw new BillingPeriodError(message)
  }
}
