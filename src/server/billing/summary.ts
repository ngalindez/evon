import type { BillingPeriod } from '@prisma/client'

import { prisma } from '@/infra/db/client'
import { type Money, ZERO, money } from '@/lib/money'
import { type DeviceRow, listDeviceRows } from '@/server/catalog'

export type DashboardDeviceRow = DeviceRow & { kwh: Money | null }

export type DashboardSummary = {
  period: BillingPeriod | null
  rows: DashboardDeviceRow[]
  totals: {
    kwh: Money
    importe: Money
    read: number
    total: number
    missing: number
  }
}

export async function getDashboardSummary(
  buildingId: string,
  selected: { year: number; month: number } = (() => {
    const now = new Date()
    return { year: now.getUTCFullYear(), month: now.getUTCMonth() + 1 }
  })(),
): Promise<DashboardSummary> {
  const period = await prisma.billingPeriod.findUnique({
    where: {
      buildingId_year_month: {
        buildingId,
        year: selected.year,
        month: selected.month,
      },
    },
  })
  const rows = await listDeviceRows(buildingId, new Date())
  const [readings, lines] = period
    ? await Promise.all([
        prisma.meterReading.findMany({
          where: { periodId: period.id },
          select: { deviceId: true, kwhConsumed: true },
        }),
        prisma.billingLine.findMany({
          where: { periodId: period.id },
          select: { kwh: true, amount: true },
        }),
      ])
    : [[], []]
  const kwhByDevice = new Map(
    readings.map((reading) => [reading.deviceId, money(reading.kwhConsumed)]),
  )
  const deviceRows = rows.map((row) => ({ ...row, kwh: kwhByDevice.get(row.id) ?? null }))
  const totalKwh = lines.reduce((sum, line) => sum.plus(line.kwh), ZERO)
  const totalImporte = lines.reduce((sum, line) => sum.plus(line.amount), ZERO)

  return {
    period,
    rows: deviceRows,
    totals: {
      kwh: totalKwh,
      importe: totalImporte,
      read: readings.length,
      total: rows.length,
      missing: rows.length - readings.length,
    },
  }
}
