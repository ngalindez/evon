import { requireBuildingAdmin } from '@/infra/auth/session'
import type { BillingPeriod, PeriodStatus } from '@prisma/client'

import { prisma } from '@/infra/db/client'
import { coversAvailableDays, isFullBillingPeriod } from '@/lib/billing-period'

export class UnapproveError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'UnapproveError'
  }
}

export function assertCanUnapprove(status: PeriodStatus): void {
  if (status === 'exported') {
    throw new UnapproveError('No se puede deshacer: el período ya fue exportado')
  }
  if (status !== 'approved') {
    throw new UnapproveError('El período no está aprobado')
  }
}

export function assertCanDiscard(
  period: Pick<BillingPeriod, 'status' | 'year' | 'month' | 'periodStart' | 'periodEnd'>,
  now: Date,
): void {
  if (
    period.status !== 'approved' ||
    isFullBillingPeriod(period) ||
    !coversAvailableDays(period, now)
  )
    throw new UnapproveError('Solo se puede descartar el último cálculo parcial')
}

export type UnapproveInput = {
  buildingId: string
  periodId: string
}

export type UnapproveResult = {
  period: BillingPeriod
  previousStatus: PeriodStatus
}

export async function unapprovePeriod(input: UnapproveInput): Promise<UnapproveResult> {
  const { buildingId, periodId } = input
  const { id: buildingAdminId } = await requireBuildingAdmin()

  return prisma.$transaction(async (tx) => {
    const period = await tx.billingPeriod.findUnique({
      where: { id: periodId, buildingId, building: { buildingAdminId } },
    })
    if (!period) {
      throw new UnapproveError('No hay período para deshacer')
    }

    const previousStatus = period.status
    assertCanUnapprove(previousStatus)
    if (!isFullBillingPeriod(period))
      throw new UnapproveError('Los cierres parciales aprobados no se pueden modificar')

    const updated = await tx.billingPeriod.update({
      where: { id: period.id, status: previousStatus },
      data: { status: 'pending_review', approvedAt: null },
    })
    await tx.billingPeriodEvent.create({ data: { periodId: period.id, kind: 'unapproved' } })

    return { period: updated, previousStatus }
  })
}

export async function discardPartialPeriod(input: UnapproveInput): Promise<void> {
  const { buildingId, periodId } = input
  const { id: buildingAdminId } = await requireBuildingAdmin()
  const period = await prisma.billingPeriod.findUnique({
    where: { id: periodId, buildingId, building: { buildingAdminId } },
  })
  if (!period) throw new UnapproveError('No hay período para descartar')
  assertCanDiscard(period, new Date())
  await prisma.billingPeriod.delete({ where: { id: period.id, status: 'approved' } })
}
