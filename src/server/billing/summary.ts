import type { BillingPeriod } from '@prisma/client'

import { prisma } from '@/infra/db/client'
import { type Money, ZERO } from '@/lib/money'
import { type DeviceRow, listDeviceRows } from '@/server/catalog'
import { derivePeriodConsumption } from '@/server/metering'

export type DashboardDeviceRow = DeviceRow & {
  kwh: Money | null
  counterStart: Money | null
  counterEnd: Money | null
}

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
  const [consumptions, lines] = period
    ? await Promise.all([
        derivePeriodConsumption(period, { allowIncomplete: true }),
        prisma.billingLine.findMany({
          where: { periodId: period.id },
          select: { kwh: true, amount: true },
        }),
      ])
    : [[], []]
  const consumptionByDevice = new Map(
    consumptions.map((consumption) => [consumption.deviceId, consumption]),
  )
  const deviceRows = rows.map((row) => {
    const consumption = consumptionByDevice.get(row.id)
    return {
      ...row,
      kwh: consumption?.kwh ?? null,
      counterStart: consumption?.counterStart ?? null,
      counterEnd: consumption?.counterEnd ?? null,
    }
  })
  const totalKwh = lines.reduce((sum, line) => sum.plus(line.kwh), ZERO)
  const totalImporte = lines.reduce((sum, line) => sum.plus(line.amount), ZERO)

  return {
    period,
    rows: deviceRows,
    totals: {
      kwh: totalKwh,
      importe: totalImporte,
      read: consumptions.length,
      total: rows.length,
      missing: rows.length - consumptions.length,
    },
  }
}
