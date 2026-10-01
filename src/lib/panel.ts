import type { PeriodStatus } from '@prisma/client'
import { z } from 'zod'
import { argentinaClock } from './billing-period'

export const monthSchema = z.string().regex(/^(20\d{2}|2100)-(0[1-9]|1[0-2])$/)
export const periodStatusSchema = z.enum([
  'open',
  'processing',
  'pending_review',
  'approved',
  'exported',
  'failed',
])
export const PERIOD_STATUS = {
  open: { label: 'Sin calcular', tone: 'neutral' },
  processing: { label: 'Calculando', tone: 'info' },
  pending_review: { label: 'Para revisar', tone: 'warning' },
  approved: { label: 'Aprobada', tone: 'success' },
  exported: { label: 'Exportada', tone: 'success' },
  failed: { label: 'Cálculo fallido', tone: 'danger' },
} as const satisfies Record<PeriodStatus, { label: string; tone: string }>

export function monthKey(year: number, month: number) {
  return `${year}-${String(month).padStart(2, '0')}`
}

export function currentMonthKey(now = new Date()) {
  const local = argentinaClock(now)
  return monthKey(local.getUTCFullYear(), local.getUTCMonth() + 1)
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
