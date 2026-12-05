import { prisma } from '@/infra/db/client'
import { billingCoverage } from '@/lib/billing-period'
import { generatePeriodPdf } from './pdf'
import { slug } from './period-csv'

export type PeriodPdfBuild = {
  filename: string
  body: Uint8Array
}

export async function buildPdfForPeriod(
  periodId: string,
  buildingAdminId: string,
): Promise<PeriodPdfBuild> {
  const period = await prisma.billingPeriod.findUnique({
    where: { id: periodId, building: { buildingAdminId } },
    include: {
      building: true,
      billingLines: { include: { unit: true }, orderBy: { unit: { label: 'asc' } } },
    },
  })
  if (!period) throw new Error(`BillingPeriod ${periodId} not found`)
  if (period.billingLines.length === 0) {
    throw new Error('El período todavía no tiene cargos calculados')
  }

  const periodLabel = billingCoverage(period)
  return {
    filename: `detalle-${slug(period.building.name)}-${periodLabel.replaceAll(' ', '-')}.pdf`,
    body: await generatePeriodPdf({
      buildingName: period.building.name,
      periodLabel,
      units: period.billingLines.map((line) => ({
        unitLabel: line.unit.label,
        kwh: line.kwh.toString(),
        amount: line.amount.toString(),
      })),
    }),
  }
}
