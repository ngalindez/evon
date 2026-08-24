import type { ConsumptionWindow } from './types'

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
  return {
    from: new Date(Date.UTC(year, month - 1, 1) + ART_OFFSET_MS),
    to: new Date(Date.UTC(year, month, 1) + ART_OFFSET_MS),
  }
}
