import { requireBuildingAdmin } from '@/infra/auth/session'
import type { BillingPeriod, Building } from '@prisma/client'
import { z } from 'zod'

import { prisma } from '@/infra/db/client'
import { ZERO } from '@/lib/money'
import type { DailyPricingRecord } from '@/lib/types'
import { type LineNotes, parseLineNotes } from './line-notes'
import { findSelectedPeriod } from './selection'

const pricingBreakdownSchema = z.array(
  z.object({
    date: z.string(),
    kwh: z.string(),
    tariffId: z.string(),
    pricePerKwh: z.string(),
    subtotal: z.string(),
  }),
)

export type PeriodReviewRow = {
  unitId: string
  uf: string
  ownerName: string | null
  devices: Array<{
    id: string
    providerDeviceId: string
  }>
  kwh: string | null
  amount: string | null
  dailyBreakdown: DailyPricingRecord[]
  notes: LineNotes
}

export type PeriodReview = {
  building: { id: string; name: string; distribuidora: string }
  period: {
    id: string
    year: number
    month: number
    status: BillingPeriod['status']
    periodStart: string
    periodEnd: string
    error: string | null
  } | null
  rows: PeriodReviewRow[]
  totals: {
    kwh: string
    amount: string
  }
}

function toPlainBuilding(building: Building) {
  return {
    id: building.id,
    name: building.name,
    distribuidora: building.distribuidora,
  }
}

function toPlainPeriod(period: BillingPeriod): PeriodReview['period'] {
  return {
    id: period.id,
    year: period.year,
    month: period.month,
    status: period.status,
    periodStart: period.periodStart.toISOString(),
    periodEnd: period.periodEnd.toISOString(),
    error: period.error,
  }
}

export async function getPeriodReview(
  buildingId: string,
  selected: { year: number; month: number } = (() => {
    const now = new Date()
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 }
  })(),
  periodId?: string,
): Promise<PeriodReview> {
  const building = await prisma.building.findUnique({
    where: { id: buildingId, buildingAdminId: (await requireBuildingAdmin()).id },
  })
  if (!building) throw new Error(`Building ${buildingId} not found`)

  const period = await findSelectedPeriod(buildingId, selected, periodId)
  const units = await prisma.unit.findMany({
    where: { buildingId },
    include: {
      meterDevices: { orderBy: { providerDeviceId: 'asc' } },
      billingLines: period ? { where: { periodId: period.id } } : false,
    },
    orderBy: { label: 'asc' },
  })

  const rows = units.map((unit): PeriodReviewRow => {
    const line = unit.billingLines?.[0]
    return {
      unitId: unit.id,
      uf: unit.label,
      ownerName: unit.ownerName,
      devices: unit.meterDevices.map(({ id, providerDeviceId }) => ({ id, providerDeviceId })),
      kwh: line?.kwh.toString() ?? null,
      amount: line?.amount.toString() ?? null,
      dailyBreakdown: line ? pricingBreakdownSchema.parse(line.pricingBreakdown) : [],
      notes: parseLineNotes(line?.detail ?? null),
    }
  })

  return {
    building: toPlainBuilding(building),
    period: period ? toPlainPeriod(period) : null,
    rows,
    totals: {
      kwh: rows.reduce((sum, row) => sum.plus(row.kwh ?? '0'), ZERO).toString(),
      amount: rows.reduce((sum, row) => sum.plus(row.amount ?? '0'), ZERO).toString(),
    },
  }
}
