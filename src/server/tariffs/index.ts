import { prisma } from '@/infra/db/client'
import { billingPeriodWindow } from '@/lib/billing-period'

export function listTariffs() {
  return prisma.tariff.findMany({
    orderBy: [{ effectiveFrom: 'desc' }, { distribuidora: 'asc' }, { classification: 'asc' }],
  })
}

export function findBillingTariff(year: number, month: number) {
  return prisma.tariff.findUnique({
    where: {
      distribuidora_classification_effectiveFrom: {
        distribuidora: 'EDENOR',
        classification: 'G1',
        effectiveFrom: billingPeriodWindow(year, month).from,
      },
    },
  })
}
