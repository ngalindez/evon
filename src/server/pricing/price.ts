import { argentinaDayStart } from '@/lib/billing-period'
import { type Money, ZERO, roundKwh, roundUnitTotal } from '@/lib/money'
import type { DailyPricingRecord } from '@/lib/types'

export type DailyPricingDay = { date: string; kwh: Money }
export type EffectiveTariff = { id: string; effectiveFrom: Date; pricePerKwh: Money }

export function priceDailyConsumption(
  days: DailyPricingDay[],
  tariffs: EffectiveTariff[],
): { kwh: Money; amount: Money; breakdown: DailyPricingRecord[] } {
  let kwh = ZERO
  let amount = ZERO
  const breakdown = days.map((day) => {
    const at = argentinaDayStart(day.date)
    const tariff = tariffs.reduce<EffectiveTariff | null>(
      (latest, candidate) =>
        candidate.effectiveFrom <= at && (!latest || candidate.effectiveFrom > latest.effectiveFrom)
          ? candidate
          : latest,
      null,
    )
    if (!tariff) throw new Error(`No hay tarifa vigente para el ${day.date}`)
    const subtotal = day.kwh.times(tariff.pricePerKwh)
    kwh = kwh.plus(day.kwh)
    amount = amount.plus(subtotal)
    return {
      date: day.date,
      kwh: day.kwh.toString(),
      tariffId: tariff.id,
      pricePerKwh: tariff.pricePerKwh.toString(),
      subtotal: subtotal.toString(),
    }
  })
  return { kwh: roundKwh(kwh), amount: roundUnitTotal(amount), breakdown }
}
