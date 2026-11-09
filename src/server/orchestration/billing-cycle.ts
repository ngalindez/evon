import { getBuilding } from '@/server/catalog'
import { type BillingPeriod, Prisma } from '@prisma/client'

import { prisma } from '@/infra/db/client'
import { sendOpsAlert } from '@/infra/notifications/alerts'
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
): Promise<{ period: BillingPeriod; previousStatus: BillingPeriod['status'] }> {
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
    return { period: existing, previousStatus: existing.status }
  if (!canClaimPeriod(existing, new Date()))
    throw new BillingPeriodError('El período ya está siendo procesado')
  const claimed = await prisma.billingPeriod.updateMany({
    where: { id: existing.id, status: existing.status, updatedAt: existing.updatedAt },
    data: { status: 'processing', error: null },
  })
  if (claimed.count !== 1) throw new BillingPeriodError('El período ya está siendo procesado')
  return {
    period: { ...existing, status: 'processing', error: null },
    previousStatus: existing.status,
  }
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
  const fullMonth = window.to.getTime() === billingPeriodWindow(year, month).to.getTime()
  if (trigger === 'cron' && !fullMonth) {
    throw new BillingPeriodError('El cierre automático requiere un mes completo')
  }
  logger.info('billing-cycle: starting monthly close', { buildingId, year, month })
  const { period, previousStatus } = await claimPeriod(buildingId, year, month, window)
  if (period.status !== 'processing') return period
  // Retrying a failed full month from the panel follows the automatic close: fresh counters,
  // files, the email, and the administrator's review. Other panel calculations approve directly.
  const review = trigger === 'cron' || (fullMonth && previousStatus === 'failed')

  try {
    if (review) {
      const reads = await readBuildingCounters(buildingId)
      if (reads.failed > 0 || reads.offline.length > 0) {
        const building = await prisma.building.findUnique({
          where: { id: buildingId },
          select: { name: true },
        })
        await sendOpsAlert({
          key: `close-devices-${period.id}`,
          subject: `Cierre ${month}/${year}: medidores sin lectura fresca`,
          lines: [
            `Consorcio ${building?.name ?? buildingId}. El cierre siguió con la lectura diaria de esos medidores.`,
            ...reads.failures.map((f) => `Sin respuesta: ${f.providerDeviceId} (${f.error})`),
            ...reads.offline.map((id) => `Desconectado en Tuya: ${id}`),
          ],
        })
      }
    }
    await buildBillingLines(period.id)
    if (review) {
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
        status: review ? 'pending_review' : 'approved',
        processedAt: completedAt,
        approvedAt: review ? null : completedAt,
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
    // The administrator sees `message`; the logs and the team alert keep the real cause.
    const cause = error instanceof Error ? error.message : String(error)
    logger.error('billing-cycle: monthly close failed', {
      buildingId,
      year,
      month,
      error: message,
      cause,
    })
    throw new BillingPeriodError(message, { cause })
  }
}
