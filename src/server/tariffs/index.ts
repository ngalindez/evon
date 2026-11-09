import { prisma } from '@/infra/db/client'
import { billingPeriodWindow } from '@/lib/billing-period'
import { normalizeDistribuidora } from '@/lib/distribuidora'

export { DISTRIBUIDORAS, normalizeDistribuidora } from '@/lib/distribuidora'
export type { Distribuidora } from '@/lib/distribuidora'

/** Every building is billed at the G1 (general use, low consumption) category of its utility. */
export const BILLING_CLASSIFICATION = 'G1' as const

export function listTariffs() {
  return prisma.tariff.findMany({
    orderBy: [{ effectiveFrom: 'desc' }, { distribuidora: 'asc' }, { classification: 'asc' }],
  })
}

/** The G1 tariff of the building's distribuidora for the billed month, or null if not imported. */
export function findBillingTariff(distribuidora: string, year: number, month: number) {
  return prisma.tariff.findUnique({
    where: {
      distribuidora_classification_effectiveFrom: {
        distribuidora: normalizeDistribuidora(distribuidora),
        classification: BILLING_CLASSIFICATION,
        effectiveFrom: billingPeriodWindow(year, month).from,
      },
    },
  })
}
