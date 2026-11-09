import type { Prisma } from '@prisma/client'

import { prisma } from '@/infra/db/client'
import { BillingPeriodError } from '@/lib/billing-period'
import { ZERO } from '@/lib/money'
import { derivePeriodConsumption } from '@/server/metering'
import { priceDailyConsumption } from '@/server/pricing'
import { BILLING_CLASSIFICATION, findBillingTariff, normalizeDistribuidora } from '@/server/tariffs'

export * from './review'
export * from './approve'
export * from './unapprove'
export * from './pending-count'

export async function buildBillingLines(periodId: string): Promise<void> {
  const period = await prisma.billingPeriod.findUnique({
    where: { id: periodId },
    include: { building: { select: { distribuidora: true } } },
  })
  if (!period) throw new Error(`BillingPeriod ${periodId} no existe`)

  const [units, consumptions, tariff] = await Promise.all([
    prisma.unit.findMany({
      where: { buildingId: period.buildingId },
      include: { meterDevices: { select: { id: true, providerDeviceId: true } } },
      orderBy: { label: 'asc' },
    }),
    derivePeriodConsumption(period, { errorPolicy: 'omit-missing-readings' }),
    findBillingTariff(period.building.distribuidora, period.year, period.month),
  ])

  if (!tariff)
    throw new BillingPeriodError(
      `No hay tarifa ${normalizeDistribuidora(period.building.distribuidora)} ${BILLING_CLASSIFICATION} para ${period.month}/${period.year}`,
    )

  const unitByDevice = new Map(
    units.flatMap((unit) => unit.meterDevices.map((device) => [device.id, unit.id] as const)),
  )
  const completeDeviceIds = new Set(consumptions.map((consumption) => consumption.deviceId))
  const daysByUnit = new Map<string, Map<string, Prisma.Decimal>>()
  for (const consumption of consumptions) {
    const unitId = unitByDevice.get(consumption.deviceId)
    if (!unitId) throw new Error(`El dispositivo ${consumption.deviceId} no pertenece al período`)
    const unitDays = daysByUnit.get(unitId) ?? new Map<string, Prisma.Decimal>()
    for (const day of consumption.dailyBreakdown) {
      unitDays.set(day.date, (unitDays.get(day.date) ?? ZERO).plus(day.kwh))
    }
    daysByUnit.set(unitId, unitDays)
  }

  const lines = units.map((unit) => {
    const incompleteDevices = unit.meterDevices.filter(
      (device) => !completeDeviceIds.has(device.id),
    )
    const unitDays = daysByUnit.get(unit.id)
    const days = [...(unitDays?.entries() ?? [])]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, kwh]) => ({ date, kwh }))
    const priced = priceDailyConsumption(days, tariff)
    return {
      periodId,
      unitId: unit.id,
      kwh: priced.kwh.toString(),
      amount: priced.amount.toString(),
      pricingBreakdown: priced.breakdown as Prisma.InputJsonValue,
      detail:
        incompleteDevices.length > 0
          ? `Lecturas incompletas: ${incompleteDevices.map((device) => device.providerDeviceId).join(', ')}`
          : null,
    }
  })

  await prisma.$transaction([
    prisma.billingLine.deleteMany({ where: { periodId } }),
    prisma.billingLine.createMany({ data: lines }),
  ])
}
