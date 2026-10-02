import { PeriodReviewScreen } from '@/components/panel/PeriodReview'
import { prisma } from '@/infra/db/client'
import { monthSchema } from '@/lib/panel'
import { getPeriodReview } from '@/server/billing/review'
import { getBuilding } from '@/server/catalog'
import { notFound } from 'next/navigation'
import { z } from 'zod'
import { approvePeriodAction, calculatePeriodAction, unapprovePeriodAction } from '../actions'

const selectionSchema = z.object({
  buildingId: z.string().min(1),
  month: monthSchema,
  periodId: z.string().min(1).optional(),
})

export default async function ReviewPage({
  searchParams,
}: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const selection = selectionSchema.safeParse(await searchParams)
  if (!selection.success) notFound()
  const { buildingId, month, periodId } = selection.data
  const [year, monthNumber] = month.split('-').map(Number)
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
  const data = await getPeriodReview(buildingId, { year, month: monthNumber }, periodId)
  return (
    <PeriodReviewScreen
      key={`${buildingId}-${month}-${data.period?.id ?? 'new'}`}
      data={data}
      currentMonth={{ year, month: monthNumber }}
      approveAction={approvePeriodAction}
      unapproveAction={unapprovePeriodAction}
      calculateAction={calculatePeriodAction}
    />
  )
}
