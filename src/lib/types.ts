/**
 * Shared, brand-agnostic types that cross module boundaries. Kept in `lib` (lowest layer) so
 * connectors, server, and app can all depend on them without depending on each other.
 */

/** A half-open time window [from, to), always in UTC. */
export interface ConsumptionWindow {
  from: Date
  to: Date
}

/**
 * A single cumulative-counter snapshot for a device, taken "now".
 *
 * This is the point-in-time read behind a MeterSample. The counter is a monotonic lifetime
 * total (kWh); period consumption is the delta between two of these. Carried as a decimal
 * string so no precision is lost before it becomes a Prisma.Decimal.
 */
export interface CounterReading {
  /** Cumulative lifetime counter as a decimal string (kWh). */
  counterKwh: string
  /** When the snapshot was taken. */
  readAt: Date
  /**
   * Whether the provider reported the device as connected. An offline device still returns its
   * last reported counter, so the reading is kept, but the counter may be stale.
   */
  online: boolean
  raw: unknown
}

export type DailyConsumptionRecord = {
  date: string
  kwh: string
  counterStart: string
  counterEnd: string
}

export type DailyPricingRecord = {
  date: string
  kwh: string
  tariffId: string
  pricePerKwh: string
  subtotal: string
}
