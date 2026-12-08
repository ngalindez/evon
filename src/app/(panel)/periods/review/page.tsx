import { PeriodReviewScreen } from '@/components/panel/PeriodReview'
import { prisma } from '@/infra/db/client'
import { monthSchema, parseMonthKey, selectedMonthKey } from '@/lib/panel'
import { getMonthBounds } from '@/server/billing/portfolio'
import { getPeriodReview } from '@/server/billing/review'
import { getBuilding } from '@/server/catalog'
import { notFound } from 'next/navigation'
import { z } from 'zod'
import {
  approvePeriodAction,
  calculatePeriodAction,
  discardPeriodAction,
  unapprovePeriodAction,
} from '../actions'

const selectionSchema = z.object({
  buildingId: z.string().min(1),
  month: monthSchema.optional(),
  periodId: z.string().min(1).optional(),
})

export default async function ReviewPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const selection = selectionSchema.safeParse(await searchParams)
  if (!selection.success) notFound()
  const { buildingId, periodId } = selection.data
  const month = selectedMonthKey(selection.data.month)
  const { year, month: monthNumber } = parseMonthKey(month)
  const building = await getBuilding(buildingId)
  if (!building) notFound()
  if (
    periodId &&
    !(await prisma.billingPeriod.findFirst({
      where: { id: periodId, buildingId, year, month: monthNumber },
      select: { id: true },
    }))
  )
    notFound()
  const [data, monthBounds] = await Promise.all([
    getPeriodReview(buildingId, { year, month: monthNumber }, periodId),
    getMonthBounds(),
  ])
  return (
    <PeriodReviewScreen
      key={`${buildingId}-${month}-${data.period?.id ?? 'new'}`}
      data={data}
      currentMonth={{ year, month: monthNumber }}
      monthBounds={monthBounds}
      approveAction={approvePeriodAction}
      unapproveAction={unapprovePeriodAction}
      calculateAction={calculatePeriodAction}
      discardAction={discardPeriodAction}
    />
  )
}
