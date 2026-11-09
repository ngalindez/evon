import { requireBuildingAdmin } from '@/infra/auth/session'
import { prisma } from '@/infra/db/client'
import { isFullBillingPeriod } from '@/lib/billing-period'
import { billingPeriodWindow } from '@/lib/billing-period'
import { normalizeDistribuidora } from '@/lib/distribuidora'
import { ZERO } from '@/lib/money'
import { currentMonthKey, lastClosedMonthKey, monthKey } from '@/lib/panel'
import { deriveStatus } from '@/server/catalog'
import { BILLING_CLASSIFICATION } from '@/server/tariffs'

export async function getPortfolio(year: number, month: number) {
  const [buildings, tariffs] = await Promise.all([
    prisma.building.findMany({
      where: { buildingAdminId: (await requireBuildingAdmin()).id },
      orderBy: { name: 'asc' },
      include: {
        units: {
          include: {
            meterDevices: {
              select: {
                samples: {
                  orderBy: { readAt: 'desc' },
                  take: 1,
                  select: { readAt: true, rawPayload: true },
                },
              },
            },
          },
        },
        billingPeriods: {
          where: { year, month },
          orderBy: [{ periodEnd: 'desc' }, { id: 'asc' }],
          select: {
            id: true,
            status: true,
            year: true,
            month: true,
            periodStart: true,
            periodEnd: true,
            error: true,
            billingLines: { select: { amount: true, detail: true } },
          },
        },
      },
    }),
    prisma.tariff.findMany({
      where: {
        classification: BILLING_CLASSIFICATION,
        effectiveFrom: billingPeriodWindow(year, month).from,
      },
      select: { distribuidora: true },
    }),
  ])
  const tariffDistribuidoras = new Set(tariffs.map((tariff) => tariff.distribuidora))
  const now = new Date()
  return buildings.map(({ units, billingPeriods, ...building }) => {
    const devices = units.flatMap((unit) => unit.meterDevices)
    const selected =
      billingPeriods.find((period) =>
        ['pending_review', 'approved', 'exported'].includes(period.status),
      ) ??
      billingPeriods[0] ??
      null
    return {
      ...building,
      unitCount: units.length,
      deviceCount: devices.length,
      overdueCount: devices.filter(
        (device) =>
          deriveStatus(device.samples[0]?.readAt ?? null, now, device.samples[0]?.rawPayload) !==
          'online',
      ).length,
      hasTariff: tariffDistribuidoras.has(normalizeDistribuidora(building.distribuidora)),
      period: selected && {
        ...selected,
        lineCount: selected.billingLines.length,
        warningCount: selected.billingLines.filter((line) => line.detail != null).length,
        total: selected.billingLines.reduce((sum, line) => sum.plus(line.amount), ZERO).toString(),
      },
    }
  })
}

export async function listUnfinishedMonths() {
  const periods = await prisma.billingPeriod.findMany({
    where: {
      status: { in: ['pending_review', 'failed'] },
      building: { buildingAdminId: (await requireBuildingAdmin()).id },
    },
    orderBy: [{ year: 'desc' }, { month: 'desc' }],
    select: { year: true, month: true, periodStart: true, periodEnd: true },
  })
  const counts = new Map<string, number>()
  for (const period of periods.filter(isFullBillingPeriod)) {
    const key = monthKey(period.year, period.month)
    counts.set(key, (counts.get(key) ?? 0) + 1)
  }
  return [...counts].map(([key, count]) => ({ key, count }))
}

export async function getMonthBounds() {
  const earliest = await prisma.billingPeriod.findFirst({
    where: { building: { buildingAdminId: (await requireBuildingAdmin()).id } },
    orderBy: [{ year: 'asc' }, { month: 'asc' }],
    select: { year: true, month: true },
  })
  const first = earliest && monthKey(earliest.year, earliest.month)
  const lastClosed = lastClosedMonthKey()
  return { min: first && first < lastClosed ? first : lastClosed, max: currentMonthKey() }
}
