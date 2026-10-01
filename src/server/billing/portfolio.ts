import { prisma } from '@/infra/db/client'
import { deriveStatus } from '@/server/catalog'

export async function getPortfolio(year: number, month: number) {
  const [buildings, tariffs] = await Promise.all([
    prisma.building.findMany({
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
          },
        },
      },
    }),
    prisma.tariff.findMany({
      where: { effectiveFrom: { lte: new Date() } },
      select: { distribuidora: true },
      distinct: ['distribuidora'],
    }),
  ])
  const utilities = new Set(tariffs.map((tariff) => tariff.distribuidora))
  const now = new Date()
  return buildings.map(({ units, billingPeriods, ...building }) => {
    const devices = units.flatMap((unit) => unit.meterDevices)
    return {
      ...building,
      unitCount: units.length,
      deviceCount: devices.length,
      overdueCount: devices.filter(
        (device) => deriveStatus(device.samples[0]?.readAt ?? null, now) !== 'online',
      ).length,
      hasTariff: utilities.has(building.distribuidora),
      period:
        billingPeriods.find((period) =>
          ['pending_review', 'approved', 'exported'].includes(period.status),
        ) ??
        billingPeriods[0] ??
        null,
    }
  })
}
