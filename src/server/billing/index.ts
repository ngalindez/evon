import type { Prisma } from '@prisma/client'

import { prisma } from '@/infra/db/client'
import { BillingPeriodError } from '@/lib/billing-period'
import { ZERO } from '@/lib/money'
import { derivePeriodConsumption } from '@/server/metering'
import { priceDailyConsumption } from '@/server/pricing'
import { findBillingTariff } from '@/server/tariffs'
import { groupedIntervalNote, joinLineNotes, unbilledDeviceNote } from './line-notes'

export * from './review'
export * from './approve'
export * from './unapprove'
export * from './pending-count'

export async function buildBillingLines(periodId: string): Promise<void> {
  const period = await prisma.billingPeriod.findUnique({
    where: { id: periodId },
  })
  if (!period) throw new Error(`BillingPeriod ${periodId} no existe`)

  const [units, { consumptions, omitted }, tariff] = await Promise.all([
    prisma.unit.findMany({
      where: { buildingId: period.buildingId },
      include: { meterDevices: { select: { id: true, providerDeviceId: true } } },
      orderBy: { label: 'asc' },
    }),
    derivePeriodConsumption(period),
    findBillingTariff(period.year, period.month),
  ])

  if (!tariff)
    throw new BillingPeriodError(`No hay tarifa EDENOR G1 para ${period.month}/${period.year}`)

  const deviceById = new Map(
    units.flatMap((unit) =>
      unit.meterDevices.map((device) => [device.id, { ...device, unitId: unit.id }] as const),
    ),
  )
  const daysByUnit = new Map<string, Map<string, Prisma.Decimal>>()
  const notesByUnit = new Map<string, string[]>()
  const addNote = (unitId: string, note: string) =>
    notesByUnit.set(unitId, [...(notesByUnit.get(unitId) ?? []), note])
  for (const device of omitted) {
    const unitId = deviceById.get(device.deviceId)?.unitId
    if (unitId) addNote(unitId, unbilledDeviceNote(device.providerDeviceId, device.reason))
  }
  for (const consumption of consumptions) {
    const device = deviceById.get(consumption.deviceId)
    if (!device) throw new Error(`El dispositivo ${consumption.deviceId} no pertenece al período`)
    const unitDays = daysByUnit.get(device.unitId) ?? new Map<string, Prisma.Decimal>()
    for (const day of consumption.dailyBreakdown) {
      unitDays.set(day.date, (unitDays.get(day.date) ?? ZERO).plus(day.kwh))
      if (day.throughDate)
        addNote(
          device.unitId,
          groupedIntervalNote(device.providerDeviceId, day.date, day.throughDate),
        )
    }
    daysByUnit.set(device.unitId, unitDays)
  }

  const lines = units.map((unit) => {
    const days = [...(daysByUnit.get(unit.id)?.entries() ?? [])]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([date, kwh]) => ({ date, kwh }))
    const priced = priceDailyConsumption(days, tariff)
    return {
      periodId,
      unitId: unit.id,
      kwh: priced.kwh.toString(),
      amount: priced.amount.toString(),
      pricingBreakdown: priced.breakdown as Prisma.InputJsonValue,
      detail: joinLineNotes(notesByUnit.get(unit.id) ?? []),
    }
  })

  await prisma.$transaction([
    prisma.billingLine.deleteMany({ where: { periodId } }),
    prisma.billingLine.createMany({ data: lines }),
  ])
}
