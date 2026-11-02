import type { PeriodStatus } from '@prisma/client'
import { z } from 'zod'
import { argentinaClock } from './billing-period'

export const monthSchema = z.string().regex(/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/)
export const PERIOD_STATUS = {
  open: { label: 'Sin calcular', tone: 'neutral' },
  processing: { label: 'Calculando', tone: 'info' },
  pending_review: { label: 'Para revisar', tone: 'warning' },
  approved: { label: 'Lista', tone: 'success' },
  exported: { label: 'Lista', tone: 'success' },
  failed: { label: 'No se pudo calcular', tone: 'danger' },
} as const satisfies Record<PeriodStatus, { label: string; tone: string }>

export function monthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, '0')}`
}

export function parseMonthKey(key: string) {
  const [year, month] = key.split('-').map(Number)
  return { year, month }
}

export function shiftMonthKey(key: string, offset: number) {
  const { year, month } = parseMonthKey(key)
  const shifted = new Date(Date.UTC(year, month - 1 + offset, 1))
  return monthKey(shifted.getUTCFullYear(), shifted.getUTCMonth() + 1)
}

export function currentMonthKey(now = new Date()) {
  const local = argentinaClock(now)
  return monthKey(local.getUTCFullYear(), local.getUTCMonth() + 1)
}

export function lastClosedMonthKey(now = new Date()) {
  return shiftMonthKey(currentMonthKey(now), -1)
}

export function selectedMonthKey(raw: unknown, now = new Date()) {
  const month = monthSchema.safeParse(raw).data
  return month && month <= currentMonthKey(now) ? month : lastClosedMonthKey(now)
}

export function monthLabel(year: number, month: number) {
  return new Intl.DateTimeFormat('es-AR', {
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(new Date(Date.UTC(year, month - 1, 1)))
}

export function reviewHref(buildingId: string, year: number, month: number, periodId?: string) {
  const query = new URLSearchParams({ buildingId, month: monthKey(year, month) })
  if (periodId) query.set('periodId', periodId)
  return `/periods/review?${query}`
}

export function coverageLabel(period: { periodStart: string | Date; periodEnd: string | Date }) {
  return new Intl.DateTimeFormat('es-AR', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'America/Argentina/Buenos_Aires',
  }).formatRange(new Date(period.periodStart), new Date(new Date(period.periodEnd).getTime() - 1))
}

export type MonthPhase = 'current' | 'last' | 'older'

export function monthPhase(key: string, now = new Date()): MonthPhase {
  if (key >= currentMonthKey(now)) return 'current'
  return key === lastClosedMonthKey(now) ? 'last' : 'older'
}

export type BuildingMonthState =
  | 'failed'
  | 'review'
  | 'setup'
  | 'calculate'
  | 'processing'
  | 'waiting'
  | 'in_course'
  | 'ready'

export function buildingMonthState(input: {
  unitCount: number
  deviceCount: number
  phase: MonthPhase
  period: { status: PeriodStatus; isFull: boolean } | null
}): BuildingMonthState {
  const { period, phase } = input
  if (period?.status === 'failed') return 'failed'
  if (period?.status === 'pending_review') return 'review'
  if (period?.status === 'processing') return 'processing'
  const finished = period?.status === 'approved' || period?.status === 'exported'
  if (finished && (period?.isFull || phase === 'current')) return 'ready'
  if (!input.unitCount || !input.deviceCount) return 'setup'
  if (phase === 'current') return 'in_course'
  return phase === 'last' ? 'waiting' : 'calculate'
}
