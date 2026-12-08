'use server'

import type { PeriodStatus } from '@prisma/client'
import { revalidatePath } from 'next/cache'
import { z } from 'zod'

import { BillingPeriodError } from '@/lib/billing-period'
import { pendingPeriodCountDelta } from '@/lib/pending-period-delta'
import {
  ApproveError,
  UnapproveError,
  approvePeriod,
  discardPartialPeriod,
  unapprovePeriod,
} from '@/server/billing'
import { runMonthlyCloseForBuilding } from '@/server/orchestration/billing-cycle'

const approveSchema = z.object({
  buildingId: z.string().min(1),
  periodId: z.string().min(1),
})

export type PeriodMutationResult =
  | { ok: true; periodStatus: PeriodStatus; pendingPeriodDelta: number }
  | { ok: false; error: string }

export type ApprovePeriodResult = PeriodMutationResult
export type UnapprovePeriodResult = PeriodMutationResult

export async function approvePeriodAction(formData: FormData): Promise<ApprovePeriodResult> {
  const parsed = approveSchema.safeParse({
    buildingId: formData.get('buildingId'),
    periodId: formData.get('periodId'),
  })
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' }
  }

  try {
    const { period, previousStatus } = await approvePeriod({
      buildingId: parsed.data.buildingId,
      periodId: parsed.data.periodId,
    })
    return {
      ok: true,
      periodStatus: period.status,
      pendingPeriodDelta: pendingPeriodCountDelta(previousStatus, period.status),
    }
  } catch (err) {
    if (err instanceof ApproveError) {
      return { ok: false, error: err.message }
    }
    throw err
  }
}

export async function unapprovePeriodAction(formData: FormData): Promise<UnapprovePeriodResult> {
  const parsed = approveSchema.safeParse({
    buildingId: formData.get('buildingId'),
    periodId: formData.get('periodId'),
  })
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' }
  }

  try {
    const { period, previousStatus } = await unapprovePeriod(parsed.data)
    return {
      ok: true,
      periodStatus: period.status,
      pendingPeriodDelta: pendingPeriodCountDelta(previousStatus, period.status),
    }
  } catch (err) {
    if (err instanceof UnapproveError) {
      return { ok: false, error: err.message }
    }
    throw err
  }
}

export type DiscardPeriodResult = { ok: true } | { ok: false; error: string }

export async function discardPeriodAction(formData: FormData): Promise<DiscardPeriodResult> {
  const parsed = approveSchema.safeParse({
    buildingId: formData.get('buildingId'),
    periodId: formData.get('periodId'),
  })
  if (!parsed.success) {
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' }
  }

  try {
    await discardPartialPeriod(parsed.data)
    revalidatePath('/', 'layout')
    return { ok: true }
  } catch (err) {
    if (err instanceof UnapproveError) {
      return { ok: false, error: err.message }
    }
    throw err
  }
}

const calculateSchema = z.object({
  buildingId: z.string().min(1),
  year: z.coerce.number().int().min(2000).max(2100),
  month: z.coerce.number().int().min(1).max(12),
})

export type CalculatePeriodResult = { ok: true; periodId: string } | { ok: false; error: string }

export async function calculatePeriodAction(formData: FormData): Promise<CalculatePeriodResult> {
  const parsed = calculateSchema.safeParse(Object.fromEntries(formData))
  if (!parsed.success)
    return { ok: false, error: parsed.error.issues[0]?.message ?? 'Datos inválidos' }
  try {
    const { buildingId, year, month } = parsed.data
    const period = await runMonthlyCloseForBuilding(buildingId, year, month, 'admin')
    revalidatePath('/', 'layout')
    return { ok: true, periodId: period.id }
  } catch (error) {
    return {
      ok: false,
      error: error instanceof BillingPeriodError ? error.message : 'No se pudo calcular el período',
    }
  }
}
