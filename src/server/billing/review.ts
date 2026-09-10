import type { BillingPeriod, Building } from '@prisma/client'
import { z } from 'zod'

import { prisma } from '@/infra/db/client'
import type { DailyPricingRecord } from '@/lib/types'
import { derivePeriodConsumption } from '@/server/metering'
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
  devices: Array<{
    id: string
    providerDeviceId: string
    kwh: string | null
    counterStart: string | null
    counterEnd: string | null
  }>
  kwh: string | null
  amount: string | null
  dailyBreakdown: DailyPricingRecord[]
  warning: string | null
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
    total: number
    withReading: number
    missing: number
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
  const building = await prisma.building.findUnique({ where: { id: buildingId } })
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
  const consumptions = period
    ? await derivePeriodConsumption(period, { errorPolicy: 'omit-billing-errors' })
    : []
  const consumptionByDevice = new Map(
    consumptions.map((consumption) => [consumption.deviceId, consumption]),
  )

  const rows = units.map((unit): PeriodReviewRow => {
    const line = unit.billingLines?.[0]
    return {
      unitId: unit.id,
      uf: unit.label,
      devices: unit.meterDevices.map((device) => {
        const consumption = consumptionByDevice.get(device.id)
        return {
          id: device.id,
          providerDeviceId: device.providerDeviceId,
          kwh: consumption?.kwh.toString() ?? null,
          counterStart: consumption?.counterStart.toString() ?? null,
          counterEnd: consumption?.counterEnd.toString() ?? null,
        }
      }),
      kwh: line?.kwh.toString() ?? null,
      amount: line?.amount.toString() ?? null,
      dailyBreakdown: line ? pricingBreakdownSchema.parse(line.pricingBreakdown) : [],
      warning: line?.detail ?? null,
    }
  })
  const withReading = units.filter((unit) =>
    unit.meterDevices.some((device) => consumptionByDevice.has(device.id)),
  ).length

  return {
    building: toPlainBuilding(building),
    period: period ? toPlainPeriod(period) : null,
    rows,
    totals: { total: rows.length, withReading, missing: rows.length - withReading },
  }
}
