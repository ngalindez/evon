import { requireBuildingAdmin } from '@/infra/auth/session'
import { prisma } from '@/infra/db/client'
import { isFullBillingPeriod } from '@/lib/billing-period'
import { ZERO } from '@/lib/money'
import { currentMonthKey, lastClosedMonthKey, monthKey } from '@/lib/panel'
import { deriveStatus } from '@/server/catalog'
import { findBillingTariff } from '@/server/tariffs'
import { hasUnbilledDevices } from './line-notes'

export async function getPortfolio(year: number, month: number) {
  const [buildings, tariff] = await Promise.all([
    prisma.building.findMany({
      where: { buildingAdminId: (await requireBuildingAdmin()).id },
      orderBy: { name: 'asc' },
      include: {
        units: {
          include: {
            meterDevices: {
              select: {
                samples: { orderBy: { readAt: 'desc' }, take: 1, select: { readAt: true } },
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
    findBillingTariff(year, month),
  ])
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
        (device) => deriveStatus(device.samples[0]?.readAt ?? null, now) !== 'online',
      ).length,
      hasTariff: tariff !== null,
      period: selected && {
        ...selected,
        lineCount: selected.billingLines.length,
        warningCount: selected.billingLines.filter((line) => hasUnbilledDevices(line.detail))
          .length,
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
