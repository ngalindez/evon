import { prisma } from '@/infra/db/client'

/** Input shape for create/update of a Tariff. Decimals are passed as strings. */
export type TariffInput = {
  distribuidora: string
  pricePerKwh: string
  effectiveFrom: Date
}

/** All Tariffs sorted by effective date (newest first). */
export function listTariffs() {
  return prisma.tariff.findMany({
    orderBy: [{ effectiveFrom: 'desc' }, { distribuidora: 'asc' }],
  })
}

/** Find one Tariff by id. Returns null if not found. */
export function getTariff(id: string) {
  return prisma.tariff.findUnique({ where: { id } })
}

/** Create a Tariff. */
export function createTariff(input: TariffInput) {
  return prisma.tariff.create({
    data: {
      distribuidora: input.distribuidora,
      pricePerKwh: input.pricePerKwh,
      effectiveFrom: input.effectiveFrom,
    },
  })
}

/** Update an existing Tariff. */
export function updateTariff(id: string, input: TariffInput) {
  return prisma.tariff.update({
    where: { id },
    data: {
      distribuidora: input.distribuidora,
      pricePerKwh: input.pricePerKwh,
      effectiveFrom: input.effectiveFrom,
    },
  })
}

export function deleteTariff(id: string) {
  return prisma.tariff.delete({ where: { id } })
}
