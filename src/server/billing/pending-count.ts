import { requireBuildingAdmin } from '@/infra/auth/session'
import { prisma } from '@/infra/db/client'

export async function countPeriodsPendingReview(): Promise<number> {
  return prisma.billingPeriod.count({
    where: {
      status: 'pending_review',
      building: { buildingAdminId: (await requireBuildingAdmin()).id },
    },
  })
}
