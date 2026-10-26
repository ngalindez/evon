import { requireBuildingAdmin } from '@/infra/auth/session'
import { prisma } from '@/infra/db/client'
import { ZERO } from '@/lib/money'
import type { PeriodStatus } from '@prisma/client'

export async function listPeriodHistory(
  filters: { buildingId?: string; year?: number; month?: number; status?: PeriodStatus } = {},
) {
  const periods = await prisma.billingPeriod.findMany({
    where: { ...filters, building: { buildingAdminId: (await requireBuildingAdmin()).id } },
    orderBy: [{ year: 'desc' }, { month: 'desc' }, { periodEnd: 'desc' }],
    include: {
      building: { select: { id: true, name: true } },
      billingLines: { select: { kwh: true, amount: true, detail: true } },
    },
  })
  return periods.map(({ billingLines, ...period }) => ({
    ...period,
    lineCount: billingLines.length,
    warningCount: billingLines.filter((line) => line.detail != null).length,
    totalKwh: billingLines.reduce((sum, line) => sum.plus(line.kwh), ZERO),
    totalImporte: billingLines.reduce((sum, line) => sum.plus(line.amount), ZERO),
  }))
}
