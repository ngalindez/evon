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

class OfflineMeterError extends Error {}

async function persistDeviceCounter(
  device: Pick<MeterDevice, 'id' | 'providerDeviceId'>,
): Promise<MeterSample> {
  const connector = new TuyaConnector()
  const checkedAt = new Date()
  let online: boolean | null = null
  try {
    await connector.authenticate()
    online = await connector.isOnline(device.providerDeviceId)
  } finally {
    await prisma.meterConnectionCheck.create({
      data: { deviceId: device.id, providerDeviceId: device.providerDeviceId, checkedAt, online },
    })
  }
  if (!online) throw new OfflineMeterError('El medidor está desconectado.')

  const reading = await connector.readCounter(device.providerDeviceId)

  return prisma.meterSample.create({
    data: {
      device: { connect: { id: device.id, providerDeviceId: device.providerDeviceId } },
      counterKwh: reading.counterKwh,
      rawPayload: reading.raw as Prisma.InputJsonValue,
      readAt: reading.readAt,
    },
  })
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

/**
 * Read every device's counter and store a sample. Called by the daily poll cron.
 *
 * One failure (offline breaker, bad creds) doesn't stop the others — it's logged and counted.
 */
export async function pollAllDevices(): Promise<{ total: number; ok: number; failed: number }> {
  const devices = await prisma.meterDevice.findMany({
    select: { id: true, providerDeviceId: true },
  })
  let ok = 0
  let failed = 0
  // ponytail: sequential loop. Parallelize / batch by connection if device count grows large.
  for (const d of devices) {
    try {
      await persistDeviceCounter(d)
      ok++
    } catch (err) {
      failed++
      logger.warn('poll-samples: device read failed', {
        deviceId: d.id,
        error: err instanceof Error ? err.message : String(err),
      })
    }
  }
  return { total: devices.length, ok, failed }
}

export async function readBuildingCounters(buildingId: string): Promise<void> {
  const devices = await prisma.meterDevice.findMany({
    where: { unit: { buildingId } },
    select: { id: true, providerDeviceId: true },
  })
  for (const device of devices) {
    try {
      await persistDeviceCounter(device)
    } catch (error) {
      if (!(error instanceof OfflineMeterError)) throw error
    }
  }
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
class CounterDecreasedError extends BillingPeriodError {}

export type DailyConsumption = {
  date: string
  /** Set when missing readings grouped several days into one interval starting at `date`. */
  throughDate?: string
  kwh: Prisma.Decimal
  counterStart: Prisma.Decimal
  counterEnd: Prisma.Decimal
}

function shiftDateKey(key: string, days: number): string {
  const date = new Date(`${key}T00:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

/**
 * Consumption between consecutive samples, from the window's first day through its closing
 * reading. A missing daily sample groups the days around it into one interval instead of
 * dropping them: the cumulative counter still gives the interval's total.
 */
export function computeDailyConsumption(
  samples: CounterSample[],
  window: ConsumptionWindow,
): DailyConsumption[] {
  const firstDate = argentinaDateKey(window.from)
  const cutoffDate = argentinaDateKey(window.to)
  const cutoffIndex = samples.findIndex((sample) => argentinaDateKey(sample.readAt) === cutoffDate)
  if (cutoffIndex < 0)
    throw new MissingMeterReadingsError(`Falta la lectura de cierre del ${cutoffDate}`)
  const relevant = samples
    .slice(0, cutoffIndex + 1)
    .filter((sample) => argentinaDateKey(sample.readAt) >= firstDate)
  if (argentinaDateKey(relevant[0].readAt) !== firstDate)
    throw new MissingMeterReadingsError(`Falta la lectura inicial del ${firstDate}`)

  const days: DailyConsumption[] = []
  for (let i = 1; i < relevant.length; i++) {
    const previous = relevant[i - 1]
    const current = relevant[i]
    const date = argentinaDateKey(previous.readAt)
    if (current.counterKwh.lessThan(previous.counterKwh)) {
      throw new CounterDecreasedError(`El contador retrocedió el ${date}`)
    }
    const delta = money(current.counterKwh).minus(previous.counterKwh)
    const endDate = shiftDateKey(argentinaDateKey(current.readAt), -1)
    const last = days.at(-1)
    if (last?.date === date) {
      last.kwh = last.kwh.plus(delta)
      last.counterEnd = current.counterKwh
      if (endDate > (last.throughDate ?? date)) last.throughDate = endDate
    } else {
      days.push({
        date,
        ...(endDate > date && { throughDate: endDate }),
        kwh: delta,
        counterStart: previous.counterKwh,
        counterEnd: current.counterKwh,
      })
    }
  }
  return days.map((day) => ({ ...day, kwh: roundKwh(day.kwh) }))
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
  kwh: Prisma.Decimal
  counterStart: Prisma.Decimal
  counterEnd: Prisma.Decimal
  dailyBreakdown: DailyConsumption[]
}

/** A device left out of the charge, with the reason shown to the administrator. */
export type OmittedDevice = { deviceId: string; providerDeviceId: string; reason: string }

/**
 * Per-device consumption for a period. A device whose readings cannot be billed (a missing
 * boundary reading or a decreasing counter) is omitted on its own, so the rest of the building
 * can still close.
 */
export async function derivePeriodConsumption(
  period: Pick<BillingPeriod, 'buildingId' | 'periodStart' | 'periodEnd'>,
): Promise<{ consumptions: PeriodDeviceConsumption[]; omitted: OmittedDevice[] }> {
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
  const omitted: OmittedDevice[] = []
  for (const device of devices) {
    try {
      const dailyBreakdown = computeDailyConsumption(device.samples, {
        from: period.periodStart,
        to: period.periodEnd,
      })
      consumptions.push({
        deviceId: device.id,
        kwh: roundKwh(dailyBreakdown.reduce((total, day) => total.plus(day.kwh), ZERO)),
        counterStart: dailyBreakdown[0]?.counterStart ?? ZERO,
        counterEnd: dailyBreakdown.at(-1)?.counterEnd ?? ZERO,
        dailyBreakdown,
      })
    } catch (error) {
      if (!(error instanceof MissingMeterReadingsError || error instanceof CounterDecreasedError))
        throw error
      omitted.push({
        deviceId: device.id,
        providerDeviceId: device.providerDeviceId,
        reason: error.message,
      })
    }
  }
  return { consumptions, omitted }
}
