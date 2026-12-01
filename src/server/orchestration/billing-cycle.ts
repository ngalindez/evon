import { getBuilding } from '@/server/catalog'
import { type BillingPeriod, Prisma } from '@prisma/client'

import { prisma } from '@/infra/db/client'
import { sendPeriodReadyEmail } from '@/infra/notifications/email'
import { logger } from '@/infra/observability/logger'
import {
  BillingPeriodError,
  argentinaClock,
  availableBillingWindow,
  billingPeriodWindow,
} from '@/lib/billing-period'
import { monthLabel } from '@/lib/panel'
import type { ConsumptionWindow } from '@/lib/types'
import { buildBillingLines } from '@/server/billing'
import { readBuildingCounters } from '@/server/metering'
import { buildCsvForPeriod } from '@/server/output/period-csv'

export function previousBillingMonth(now: Date): { year: number; month: number } {
  const local = argentinaClock(now)
  const previous = new Date(Date.UTC(local.getUTCFullYear(), local.getUTCMonth() - 1, 1))
  return { year: previous.getUTCFullYear(), month: previous.getUTCMonth() + 1 }
}

// Longer than the 800s Vercel function maximum, so a processing period this old has no live owner.
const PROCESSING_LEASE_MS = 15 * 60 * 1000

export function canClaimPeriod(
  period: Pick<BillingPeriod, 'status' | 'updatedAt'>,
  now: Date,
): boolean {
  if (period.status === 'processing')
    return now.getTime() - period.updatedAt.getTime() > PROCESSING_LEASE_MS
  return period.status === 'open' || period.status === 'failed'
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
  if (!canClaimPeriod(existing, new Date()))
    throw new BillingPeriodError('El período ya está siendo procesado')
  const claimed = await prisma.billingPeriod.updateMany({
    where: { id: existing.id, status: existing.status, updatedAt: existing.updatedAt },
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
      const building = await prisma.building.findUniqueOrThrow({
        where: { id: buildingId },
        select: { name: true, buildingAdminId: true, buildingAdmin: { select: { email: true } } },
      })
      const csv = await buildCsvForPeriod(period.id, building.buildingAdminId)
      await sendPeriodReadyEmail({
        to: building.buildingAdmin.email,
        buildingName: building.name,
        periodLabel: monthLabel(period.year, period.month),
        idempotencyKey: `period-ready-${period.id}`,
        csv: {
          filename: csv.filename,
          content: csv.body,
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
