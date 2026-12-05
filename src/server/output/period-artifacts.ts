import { prisma } from '@/infra/db/client'
import { putObject } from '@/infra/storage/r2'
import { billingCoverage } from '@/lib/billing-period'
import { type PeriodCsvBuild, buildCsvForPeriod } from './period-csv'
import { buildPdfForPeriod } from './period-pdf'

export type PeriodArtifacts = {
  csv: PeriodCsvBuild
  adminEmail: string
  buildingName: string
  periodLabel: string
}

export async function generatePeriodArtifacts(periodId: string): Promise<PeriodArtifacts> {
  const period = await prisma.billingPeriod.findUnique({
    where: { id: periodId },
    include: { building: { include: { buildingAdmin: true } } },
  })
  if (!period) throw new Error(`BillingPeriod ${periodId} not found`)

  const adminId = period.building.buildingAdminId
  const csv = await buildCsvForPeriod(periodId, adminId)
  const pdf = await buildPdfForPeriod(periodId, adminId)
  const prefix = `periods/${period.id}`
  const csvKey = `${prefix}/${csv.filename}`
  const pdfKey = `${prefix}/${pdf.filename}`
  await putObject(csvKey, Buffer.from(csv.body, 'utf8'), 'text/csv; charset=utf-8')
  await putObject(pdfKey, pdf.body, 'application/pdf')

  const profile = period.building.exportProfile
  await prisma.$transaction([
    prisma.outputFile.deleteMany({ where: { periodId } }),
    prisma.outputFile.createMany({
      data: [
        {
          periodId,
          kind: 'csv',
          profile,
          storageKey: csvKey,
          contentType: 'text/csv; charset=utf-8',
        },
        { periodId, kind: 'pdf', profile, storageKey: pdfKey, contentType: 'application/pdf' },
      ],
    }),
  ])

  return {
    csv,
    adminEmail: period.building.buildingAdmin.email,
    buildingName: period.building.name,
    periodLabel: billingCoverage(period),
  }
}
