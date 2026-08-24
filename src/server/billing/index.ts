import type { Prisma } from '@prisma/client'
import { z } from 'zod'

import { prisma } from '@/infra/db/client'
import { ZERO, money } from '@/lib/money'
import { priceDailyConsumption } from '@/server/pricing'

export * from './summary'
export * from './review'
export * from './approve'
export * from './unapprove'
export * from './pending-count'
export * from './picker'
export * from './history'

/**
 * Billing: turn a Billing period's Readings into one Billing line per Unit.
 *
 * Plain English: after metering has stored the month's Readings, this aggregates them by Unit,
 * applies the Tariff in effect to the kWh, and writes one charge per Unit — including Units at $0,
 * so the expensas-software import is complete.
 */

const dailyConsumptionSchema = z.array(
  z.object({
    date: z.string(),
    kwh: z.string(),
    counterStart: z.string(),
    counterEnd: z.string(),
  }),
)

export async function buildBillingLines(periodId: string): Promise<void> {
  const period = await prisma.billingPeriod.findUnique({
    where: { id: periodId },
    include: { building: true },
  })
  if (!period) throw new Error(`BillingPeriod ${periodId} no existe`)

  const [units, readings, tariffs] = await Promise.all([
    prisma.unit.findMany({ where: { buildingId: period.buildingId }, orderBy: { label: 'asc' } }),
    prisma.meterReading.findMany({
      where: { periodId },
      include: { device: { select: { unitId: true } } },
    }),
    prisma.tariff.findMany({
      where: {
        distribuidora: period.building.distribuidora,
        effectiveFrom: { lt: period.periodEnd },
      },
      orderBy: { effectiveFrom: 'asc' },
    }),
  ])

  const daysByUnit = new Map<string, Map<string, Prisma.Decimal>>()
  for (const reading of readings) {
    const unitDays = daysByUnit.get(reading.device.unitId) ?? new Map<string, Prisma.Decimal>()
    for (const day of dailyConsumptionSchema.parse(reading.dailyBreakdown)) {
      unitDays.set(day.date, (unitDays.get(day.date) ?? ZERO).plus(money(day.kwh)))
    }
    daysByUnit.set(reading.device.unitId, unitDays)
  }

  const tariffInputs = tariffs.map((tariff) => ({
    id: tariff.id,
    effectiveFrom: tariff.effectiveFrom,
    pricePerKwh: money(tariff.pricePerKwh),
  }))
  const lines = units.map((unit) => {
    const unitDays = daysByUnit.get(unit.id)
    const days = [...(unitDays?.entries() ?? [])]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, kwh]) => ({ date, kwh }))
    const priced = priceDailyConsumption(days, tariffInputs)
    return {
      periodId,
      unitId: unit.id,
      kwh: priced.kwh.toString(),
      amount: priced.amount.toString(),
      pricingBreakdown: priced.breakdown as Prisma.InputJsonValue,
    }
  })

  await prisma.$transaction([
    prisma.billingLine.deleteMany({ where: { periodId } }),
    prisma.billingLine.createMany({ data: lines }),
  ])
}
