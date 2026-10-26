import { requireBuildingAdmin } from '@/infra/auth/session'
import { prisma } from '@/infra/db/client'

export async function findSelectedPeriod(
  buildingId: string,
  selected: { year: number; month: number },
  periodId?: string,
) {
  const where = {
    buildingId,
    building: { buildingAdminId: (await requireBuildingAdmin()).id },
    year: selected.year,
    month: selected.month,
  }
  if (periodId) {
    const period = await prisma.billingPeriod.findFirst({ where: { ...where, id: periodId } })
    if (!period) throw new Error('El período no pertenece al consorcio y mes seleccionados')
    return period
  }
  const completed = await prisma.billingPeriod.findFirst({
    where: { ...where, status: { in: ['pending_review', 'approved', 'exported'] } },
    orderBy: [{ periodEnd: 'desc' }, { id: 'asc' }],
  })
  return (
    completed ??
    prisma.billingPeriod.findFirst({ where, orderBy: [{ periodEnd: 'desc' }, { id: 'asc' }] })
  )
}
