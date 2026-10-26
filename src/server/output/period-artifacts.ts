import { prisma } from '@/infra/db/client'
import { putObject } from '@/infra/storage/r2'
import { billingCoverage } from '@/lib/billing-period'
import { generateUnitPdf } from './pdf'
import { type PeriodCsvBuild, buildCsvForPeriod } from './period-csv'

export type PeriodArtifacts = {
  csv: PeriodCsvBuild
  adminEmail: string
  buildingName: string
  periodLabel: string
}

export async function generatePeriodArtifacts(periodId: string): Promise<PeriodArtifacts> {
  const period = await prisma.billingPeriod.findUnique({
    where: { id: periodId },
    include: {
      building: { include: { buildingAdmin: true } },
      billingLines: { include: { unit: true }, orderBy: { unit: { label: 'asc' } } },
    },
  })
  if (!period) throw new Error(`BillingPeriod ${periodId} not found`)
  if (period.billingLines.length === 0) {
    throw new Error('El período todavía no tiene cargos calculados')
  }

  const csv = await buildCsvForPeriod(periodId, period.building.buildingAdminId)
  const prefix = `periods/${period.id}`
  const csvKey = `${prefix}/${csv.filename}`
  await putObject(csvKey, Buffer.from(csv.body, 'utf8'), 'text/csv; charset=utf-8')

  const files = [
    {
      periodId,
      kind: 'csv',
      profile: period.building.exportProfile,
      storageKey: csvKey,
      contentType: 'text/csv; charset=utf-8',
    },
  ]
  const periodLabel = billingCoverage(period)
  for (const line of period.billingLines) {
    const key = `${prefix}/units/${line.unitId}.pdf`
    const pdf = await generateUnitPdf({
      buildingName: period.building.name,
      unitLabel: line.unit.label,
      periodLabel,
      kwh: line.kwh.toString(),
      amount: line.amount.toString(),
    })
    await putObject(key, pdf, 'application/pdf')
    files.push({
      periodId,
      kind: 'pdf',
      profile: period.building.exportProfile,
      storageKey: key,
      contentType: 'application/pdf',
    })
  }

  await prisma.$transaction([
    prisma.outputFile.deleteMany({ where: { periodId } }),
    prisma.outputFile.createMany({ data: files }),
  ])

  return {
    csv,
    adminEmail: period.building.buildingAdmin.email,
    buildingName: period.building.name,
    periodLabel,
  }
}
