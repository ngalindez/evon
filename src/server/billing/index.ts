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

  const missingDatesByDevice = new Map(
    consumptions.map((consumption) => [consumption.deviceId, consumption.missingDates] as const),
  )
  const lines = units.map((unit) => {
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
      detail: lineWarning(unit.meterDevices, completeDeviceIds, missingDatesByDevice),
    }
  })

  await prisma.$transaction([
    prisma.billingLine.deleteMany({ where: { periodId } }),
    prisma.billingLine.createMany({ data: lines }),
  ])
}

/** "2026-10-03" -> "03/10" */
function shortDate(date: string): string {
  return `${date.slice(8, 10)}/${date.slice(5, 7)}`
}

/**
 * The warning shown next to a unit's charge, or null when every reading is there.
 *
 * "Lecturas incompletas" means a device was left out of the charge (no closing reading, or no
 * reading at all in the window). "Días sin lectura" means the device was billed in full, but some
 * days had no reading, so their consumption was booked on the next day that had one.
 */
export function lineWarning(
  devices: { id: string; providerDeviceId: string }[],
  completeDeviceIds: Set<string>,
  missingDatesByDevice: Map<string, string[]>,
): string | null {
  const warnings: string[] = []
  const incomplete = devices.filter((device) => !completeDeviceIds.has(device.id))
  if (incomplete.length > 0)
    warnings.push(
      `Lecturas incompletas: ${incomplete.map((device) => device.providerDeviceId).join(', ')}`,
    )
  for (const device of devices) {
    const missing = missingDatesByDevice.get(device.id) ?? []
    if (missing.length > 0)
      warnings.push(
        `Días sin lectura (${device.providerDeviceId}): ${missing.map(shortDate).join(', ')}`,
      )
  }
  return warnings.length > 0 ? warnings.join(' · ') : null
}
