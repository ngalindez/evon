import { requireBuildingAdmin } from '@/infra/auth/session'
import type { BillingPeriod, PeriodStatus } from '@prisma/client'

import { prisma } from '@/infra/db/client'

export class ApproveError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ApproveError'
  }
}

export function assertCanApprove(status: PeriodStatus): void {
  if (status !== 'pending_review') {
    throw new ApproveError('El período todavía no está listo para aprobar')
  }
}

export type ApproveInput = {
  buildingId: string
  periodId: string
}

export type ApproveResult = {
  period: BillingPeriod
  previousStatus: PeriodStatus
}

export async function approvePeriod(input: ApproveInput): Promise<ApproveResult> {
  const { buildingId, periodId } = input
  const { id: buildingAdminId } = await requireBuildingAdmin()
  return prisma.$transaction(async (tx) => {
    const period = await tx.billingPeriod.findUnique({
      where: { id: periodId, buildingId, building: { buildingAdminId } },
    })
    if (!period) throw new ApproveError('No hay período para aprobar')
    assertCanApprove(period.status)
    const updated = await tx.billingPeriod.update({
      where: { id: period.id, status: period.status },
      data: { status: 'approved', approvedAt: new Date() },
    })
    await tx.billingPeriodEvent.create({ data: { periodId: period.id, kind: 'approved' } })
    return { period: updated, previousStatus: period.status }
  })
}
