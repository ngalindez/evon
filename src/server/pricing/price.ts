import { argentinaDateKey } from '@/lib/billing-period'
import { type Money, ZERO, roundKwh, roundUnitTotal } from '@/lib/money'
import type { DailyPricingRecord } from '@/lib/types'

export type DailyPricingDay = { date: string; kwh: Money }
export type MonthlyTariff = { id: string; effectiveFrom: Date; pricePerKwh: Money }

export function priceDailyConsumption(
  days: DailyPricingDay[],
  tariff: MonthlyTariff,
): { kwh: Money; amount: Money; breakdown: DailyPricingRecord[] } {
  let kwh = ZERO
  let amount = ZERO
  const month = argentinaDateKey(tariff.effectiveFrom).slice(0, 7)
  const breakdown = days.map((day) => {
    if (day.date.slice(0, 7) !== month) throw new Error(`No hay tarifa para el mes de ${day.date}`)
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
