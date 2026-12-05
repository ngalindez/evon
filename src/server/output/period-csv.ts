import { prisma } from '@/infra/db/client'
import { argentinaDateKey, billingCoverage } from '@/lib/billing-period'
import { generateCsv } from './csv'
import type { ExportLine } from './csv-profile'
import { genericProfile } from './generic-profile'

export type PeriodCsvBuild = {
  filename: string
  body: string
  rowCount: number
}

export function slug(value: string): string {
  return value
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/(^-|-$)/g, '')
}

export async function buildCsvForPeriod(
  periodId: string,
  buildingAdminId: string,
): Promise<PeriodCsvBuild> {
  const period = await prisma.billingPeriod.findUnique({
    where: { id: periodId, building: { buildingAdminId } },
    include: { building: true },
  })
  if (!period) throw new Error(`BillingPeriod ${periodId} not found`)

  const persistedLines = await prisma.billingLine.findMany({
    where: { periodId },
    include: { unit: { select: { label: true, externalRef: true } } },
    orderBy: { unit: { label: 'asc' } },
  })
  if (persistedLines.length === 0) {
    throw new Error('El período todavía no tiene cargos calculados')
  }

  const startDate = argentinaDateKey(period.periodStart)
  const endDate = argentinaDateKey(new Date(period.periodEnd.getTime() - 1))
  const lines: ExportLine[] = persistedLines.map((line) => ({
    unitRef: line.unit.externalRef ?? line.unit.label,
    amount: line.amount.toString(),
    kwh: line.kwh.toString(),
    startDate,
    endDate,
  }))

  return {
    filename: `expensas-${slug(period.building.name)}-${billingCoverage(period).replaceAll(' ', '-')}.csv`,
    body: generateCsv(lines, genericProfile),
    rowCount: lines.length,
  }
}
