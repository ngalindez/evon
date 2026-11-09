import { requireBuildingAdmin } from '@/infra/auth/session'
import type { BillingPeriod, MeterDevice, MeterSample, Prisma } from '@prisma/client'

import { TuyaConnector } from '@/connectors/tuya/tuya-connector'
import { prisma } from '@/infra/db/client'
import { logger } from '@/infra/observability/logger'
import { BillingPeriodError, argentinaClock, argentinaDateKey } from '@/lib/billing-period'
import { ZERO, money, roundKwh } from '@/lib/money'
import type { ConsumptionWindow } from '@/lib/types'

/**
 * Metering: read cumulative counters from the breakers' clouds and store them.
 *
 * Plain English: each breaker only reports a lifetime kWh total. We snapshot that number into a
 * MeterSample — on demand, at setup (the baseline), and once a day by cron. How much was used in
 * any span is the difference between two snapshots, which is also what drives the usage graph.
 */

/**
 * Read a device's current cumulative counter and persist it as a MeterSample.
 *
 * Used by manual reads and device setup after verifying administrator ownership.
 */
export async function readDeviceCounter(deviceId: string): Promise<MeterSample> {
  const device = await prisma.meterDevice.findUnique({
    where: {
      id: deviceId,
      unit: { building: { buildingAdminId: (await requireBuildingAdmin()).id } },
    },
  })
  if (!device) throw new Error(`Dispositivo ${deviceId} no encontrado.`)

  return persistDeviceCounter(device)
}

async function persistDeviceCounter(
  device: Pick<MeterDevice, 'id' | 'providerDeviceId'>,
): Promise<MeterSample & { online: boolean }> {
  const connector = new TuyaConnector()
  await connector.authenticate()
  const reading = await connector.readCounter(device.providerDeviceId)

  const sample = await prisma.meterSample.create({
    data: {
      deviceId: device.id,
      counterKwh: reading.counterKwh,
      rawPayload: reading.raw as Prisma.InputJsonValue,
      readAt: reading.readAt,
    },
  })
  return { ...sample, online: reading.online }
}

/** The most recent sample for a device, or null if it has never been read. */
export async function getLatestSample(deviceId: string): Promise<MeterSample | null> {
  return prisma.meterSample.findFirst({
    where: {
      deviceId,
      device: { unit: { building: { buildingAdminId: (await requireBuildingAdmin()).id } } },
    },
    orderBy: { readAt: 'desc' },
  })
}

/** Outcome of reading a set of devices; device IDs are the provider (Tuya) IDs. */
export type CounterReadReport = {
  total: number
  ok: number
  failed: number
  /** Devices that could not be read at all, with the provider's error message. */
  failures: { providerDeviceId: string; error: string }[]
  /** Devices read while reported offline: their counter may be stale. */
  offline: string[]
}

/**
 * Read each device and store a sample. One failure (unreachable breaker, provider error) never
 * stops the others: it is logged and reported.
 */
async function readDevices(
  devices: Pick<MeterDevice, 'id' | 'providerDeviceId'>[],
  source: string,
): Promise<CounterReadReport> {
  const report: CounterReadReport = {
    total: devices.length,
    ok: 0,
    failed: 0,
    failures: [],
    offline: [],
  }
  // ponytail: sequential loop. Parallelize / batch by connection if device count grows large.
  for (const device of devices) {
    try {
      const sample = await persistDeviceCounter(device)
      report.ok++
      if (!sample.online) {
        report.offline.push(device.providerDeviceId)
        logger.warn(`${source}: device offline, stored its last reported counter`, {
          deviceId: device.id,
          providerDeviceId: device.providerDeviceId,
        })
      }
    } catch (err) {
      const error = err instanceof Error ? err.message : String(err)
      report.failed++
      report.failures.push({ providerDeviceId: device.providerDeviceId, error })
      logger.warn(`${source}: device read failed`, {
        deviceId: device.id,
        providerDeviceId: device.providerDeviceId,
        error,
      })
    }
  }
  return report
}

/** Read every device's counter and store a sample. Called by the daily poll cron. */
export async function pollAllDevices(): Promise<CounterReadReport> {
  const devices = await prisma.meterDevice.findMany({
    select: { id: true, providerDeviceId: true },
  })
  return readDevices(devices, 'poll-samples')
}

/**
 * Fresh counters for a building's close. Best effort: a breaker that cannot be read does not stop
 * the close, because the daily poll already stored that morning's closing reading. If neither
 * read exists, the device ends up under "Lecturas incompletas".
 */
export async function readBuildingCounters(buildingId: string): Promise<CounterReadReport> {
  const devices = await prisma.meterDevice.findMany({
    where: { unit: { buildingId } },
    select: { id: true, providerDeviceId: true },
  })
  return readDevices(devices, 'monthly-close')
}

export type Granularity = 'day' | 'week' | 'month'

export type UsageBucket = {
  /** Stable bucket key (e.g. "2026-06-23"). */
  key: string
  /** Short human label for the axis (e.g. "23/06"). */
  label: string
  /** kWh used in this bucket. */
  kwh: number
}

function bucketOf(readAt: Date, granularity: Granularity): { key: string; label: string } {
  const art = argentinaClock(readAt)
  const y = art.getUTCFullYear()
  const m = art.getUTCMonth() + 1
  const d = art.getUTCDate()
  const dd = String(d).padStart(2, '0')
  const mm = String(m).padStart(2, '0')
  if (granularity === 'month') {
    return { key: `${y}-${mm}`, label: `${mm}/${String(y).slice(2)}` }
  }
  if (granularity === 'week') {
    // Monday-anchored week. getUTCDay: 0=Sun..6=Sat -> days since Monday.
    const daysSinceMonday = (art.getUTCDay() + 6) % 7
    const monday = new Date(art.getTime() - daysSinceMonday * 24 * 60 * 60 * 1000)
    const wm = String(monday.getUTCMonth() + 1).padStart(2, '0')
    const wd = String(monday.getUTCDate()).padStart(2, '0')
    return { key: `${monday.getUTCFullYear()}-${wm}-${wd}`, label: `${wd}/${wm}` }
  }
  return { key: `${y}-${mm}-${dd}`, label: `${dd}/${mm}` }
}

const MAX_BUCKETS: Record<Granularity, number> = { day: 30, week: 12, month: 12 }

/**
 * Usage per bucket (daily/weekly/monthly) for a device's graph.
 *
 * Plain English: the counter only ever goes up, so usage between two snapshots is the difference.
 * We compute each adjacent difference, drop it into the bucket of the later snapshot, and sum.
 * A drop in the counter means the device was reset, so we count just the new value rather than a
 * negative number. Returns at most the last N buckets.
 */
/** One cumulative-counter snapshot — the pure inputs to {@link computeUsageSeries}. */
export type CounterSample = { counterKwh: Prisma.Decimal; readAt: Date }

class MissingMeterReadingsError extends BillingPeriodError {}

export type DailyConsumption = {
  date: string
  kwh: Prisma.Decimal
  counterStart: Prisma.Decimal
  counterEnd: Prisma.Decimal
  /** False when the device has no stored sample on this day (offline breaker, failed poll). */
  sampled: boolean
}

function dateKeysInWindow(window: ConsumptionWindow): string[] {
  const keys: string[] = []
  const last = argentinaDateKey(new Date(window.to.getTime() - 1))
  let key = argentinaDateKey(window.from)
  while (key <= last) {
    keys.push(key)
    const next = new Date(`${key}T00:00:00Z`)
    next.setUTCDate(next.getUTCDate() + 1)
    key = next.toISOString().slice(0, 10)
  }
  return keys
}

/**
 * Daily consumption of one device inside a billing window.
 *
 * Plain English: the breaker reports a lifetime counter, so the window's total is simply the
 * closing reading minus the first reading. Each difference between two consecutive readings is
 * booked on the day of the earlier reading. A day without any reading (the breaker was offline or
 * the poll failed) is kept at 0 kWh and marked `sampled: false`: its consumption is not lost, it
 * shows up in the next reading. The same applies to a device installed mid-month, which starts at
 * its first reading. Two readings are mandatory: the closing-day one and at least one before it.
 */
export function computeDailyConsumption(
  samples: CounterSample[],
  window: ConsumptionWindow,
): DailyConsumption[] {
  const expectedDates = dateKeysInWindow(window)
  const expected = new Set(expectedDates)
  const cutoffDate = argentinaDateKey(window.to)
  const cutoffIndex = samples.findIndex((sample) => argentinaDateKey(sample.readAt) === cutoffDate)
  if (cutoffIndex < 0)
    throw new MissingMeterReadingsError(`Falta la lectura de cierre del ${cutoffDate}`)
  const readings = samples
    .slice(0, cutoffIndex + 1)
    .filter(
      (sample, index) => index === cutoffIndex || expected.has(argentinaDateKey(sample.readAt)),
    )
  if (readings.length < 2) throw new MissingMeterReadingsError('No hay lecturas dentro del período')
  const sampledDates = new Set(readings.map((sample) => argentinaDateKey(sample.readAt)))

  const days = new Map<string, DailyConsumption>()
  for (let i = 1; i < readings.length; i++) {
    const previous = readings[i - 1]
    const current = readings[i]
    const date = argentinaDateKey(previous.readAt)
    if (current.counterKwh.lessThan(previous.counterKwh)) {
      throw new BillingPeriodError(`El contador retrocedió el ${date}`)
    }
    const delta = money(current.counterKwh).minus(previous.counterKwh)
    const day = days.get(date)
    if (day) {
      day.kwh = day.kwh.plus(delta)
      day.counterEnd = current.counterKwh
    } else {
      days.set(date, {
        date,
        kwh: delta,
        counterStart: previous.counterKwh,
        counterEnd: current.counterKwh,
        sampled: true,
      })
    }
  }

  let counter = readings[0].counterKwh
  return expectedDates.map((date) => {
    const day = days.get(date)
    if (day) {
      counter = day.counterEnd
      return { ...day, kwh: roundKwh(day.kwh) }
    }
    return {
      date,
      kwh: roundKwh(ZERO),
      counterStart: counter,
      counterEnd: counter,
      sampled: sampledDates.has(date),
    }
  })
}

/** Pure bucketing of counter snapshots into per-period usage. Exported for testing. */
export function computeUsageSeries(
  samples: CounterSample[],
  granularity: Granularity,
): UsageBucket[] {
  if (samples.length < 2) return []

  const totals = new Map<string, { label: string; kwh: Prisma.Decimal }>()
  for (let i = 1; i < samples.length; i++) {
    const prev = samples[i - 1].counterKwh
    const curr = samples[i].counterKwh
    const delta = curr.lessThan(prev) ? money(curr) : money(curr).minus(prev)
    const { key, label } = bucketOf(samples[i].readAt, granularity)
    const acc = totals.get(key)
    if (acc) acc.kwh = acc.kwh.plus(delta)
    else totals.set(key, { label, kwh: delta })
  }

  const buckets = [...totals.entries()]
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    .map(([key, v]) => ({ key, label: v.label, kwh: v.kwh.toNumber() }))
  return buckets.slice(-MAX_BUCKETS[granularity])
}

export async function getUsageSeries(
  deviceId: string,
  granularity: Granularity,
): Promise<UsageBucket[]> {
  const samples = await prisma.meterSample.findMany({
    where: {
      deviceId,
      device: { unit: { building: { buildingAdminId: (await requireBuildingAdmin()).id } } },
    },
    orderBy: { readAt: 'asc' },
    select: { counterKwh: true, readAt: true },
  })
  return computeUsageSeries(samples, granularity)
}

export type PeriodDeviceConsumption = {
  deviceId: string
  /** Billing days without a stored reading, in YYYY-MM-DD form. */
  missingDates: string[]
  kwh: Prisma.Decimal
  counterStart: Prisma.Decimal
  counterEnd: Prisma.Decimal
  dailyBreakdown: DailyConsumption[]
}

type ConsumptionErrorPolicy = 'throw' | 'omit-missing-readings' | 'omit-billing-errors'

export async function derivePeriodConsumption(
  period: Pick<BillingPeriod, 'buildingId' | 'periodStart' | 'periodEnd'>,
  { errorPolicy = 'throw' }: { errorPolicy?: ConsumptionErrorPolicy } = {},
): Promise<PeriodDeviceConsumption[]> {
  const devices = await prisma.meterDevice.findMany({
    where: { unit: { buildingId: period.buildingId } },
    select: {
      id: true,
      providerDeviceId: true,
      samples: {
        where: {
          readAt: {
            gte: period.periodStart,
            lt: new Date(period.periodEnd.getTime() + 24 * 60 * 60 * 1000),
          },
        },
        orderBy: [{ readAt: 'asc' }, { id: 'asc' }],
        select: { counterKwh: true, readAt: true },
      },
    },
  })

  const consumptions: PeriodDeviceConsumption[] = []
  for (const device of devices) {
    try {
      const dailyBreakdown = computeDailyConsumption(device.samples, {
        from: period.periodStart,
        to: period.periodEnd,
      })
      const first = dailyBreakdown[0]
      const last = dailyBreakdown.at(-1)
      if (!first || !last) {
        throw new MissingMeterReadingsError(
          `No hay lecturas para el dispositivo ${device.providerDeviceId}`,
        )
      }
      consumptions.push({
        deviceId: device.id,
        missingDates: dailyBreakdown.filter((day) => !day.sampled).map((day) => day.date),
        kwh: roundKwh(dailyBreakdown.reduce((total, day) => total.plus(day.kwh), ZERO)),
        counterStart: first.counterStart,
        counterEnd: last.counterEnd,
        dailyBreakdown,
      })
    } catch (error) {
      if (
        (errorPolicy === 'omit-billing-errors' && error instanceof BillingPeriodError) ||
        (errorPolicy === 'omit-missing-readings' && error instanceof MissingMeterReadingsError)
      )
        continue
      if (error instanceof BillingPeriodError)
        throw new BillingPeriodError(`${device.providerDeviceId}: ${error.message}`)
      throw error
    }
  }
  return consumptions
}

/**
 * Argentina calendar days in the last `days` days (today excluded) without any sample. Used by
 * the pilot check to spot breakers that keep missing the daily poll.
 */
export function daysWithoutSample(readAts: Date[], days: number, now: Date): string[] {
  const sampled = new Set(readAts.map(argentinaDateKey))
  const today = argentinaDateKey(now)
  const missing: string[] = []
  for (let offset = days; offset >= 1; offset--) {
    const day = new Date(`${today}T12:00:00Z`)
    day.setUTCDate(day.getUTCDate() - offset)
    const key = day.toISOString().slice(0, 10)
    if (!sampled.has(key)) missing.push(key)
  }
  return missing
}
