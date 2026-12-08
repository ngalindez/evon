import type { ConsumptionWindow } from './types'

export class BillingPeriodError extends Error {}

// Argentina has used fixed UTC-3 without daylight saving since 2009.
const ART_OFFSET_MS = 3 * 60 * 60 * 1000

export function argentinaClock(at: Date): Date {
  return new Date(at.getTime() - ART_OFFSET_MS)
}

export function argentinaDateKey(at: Date): string {
  return argentinaClock(at).toISOString().slice(0, 10)
}

export function argentinaDayStart(date: string): Date {
  return new Date(Date.parse(`${date}T00:00:00Z`) + ART_OFFSET_MS)
}

export function billingPeriodWindow(year: number, month: number): ConsumptionWindow {
  if (
    !Number.isInteger(year) ||
    year < 2000 ||
    year > 2100 ||
    !Number.isInteger(month) ||
    month < 1 ||
    month > 12
  ) {
    throw new BillingPeriodError('Mes inválido')
  }
  return {
    from: new Date(Date.UTC(year, month - 1, 1) + ART_OFFSET_MS),
    to: new Date(Date.UTC(year, month, 1) + ART_OFFSET_MS),
  }
}

export function availableBillingWindow(year: number, month: number, now: Date): ConsumptionWindow {
  const full = billingPeriodWindow(year, month)
  const today = argentinaDayStart(argentinaDateKey(now))
  const to = new Date(Math.min(full.to.getTime(), today.getTime()))
  if (to <= full.from)
    throw new BillingPeriodError('El mes seleccionado todavía no tiene días completos')
  return { from: full.from, to }
}

export function isFullBillingPeriod(period: {
  year: number
  month: number
  periodStart: Date | string
  periodEnd: Date | string
}): boolean {
  const full = billingPeriodWindow(period.year, period.month)
  return (
    new Date(period.periodStart).getTime() === full.from.getTime() &&
    new Date(period.periodEnd).getTime() === full.to.getTime()
  )
}

export function coversAvailableDays(
  period: { year: number; month: number; periodEnd: Date | string },
  now: Date,
): boolean {
  return (
    new Date(period.periodEnd).getTime() ===
    availableBillingWindow(period.year, period.month, now).to.getTime()
  )
}

export function billingCoverage(period: {
  periodStart: Date | string
  periodEnd: Date | string
}): string {
  return `${argentinaDateKey(new Date(period.periodStart))} al ${argentinaDateKey(new Date(new Date(period.periodEnd).getTime() - 1))}`
}
