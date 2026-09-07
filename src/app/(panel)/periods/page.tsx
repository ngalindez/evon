import { PeriodReviewScreen } from '@/components/panel/PeriodReview'
import { getActivePeriod, getPeriodReview } from '@/server/billing'
import { getActiveBuilding } from '@/server/catalog'
import { Building2 } from 'lucide-react'
import { approvePeriodAction, calculatePeriodAction, unapprovePeriodAction } from './actions'

export const dynamic = 'force-dynamic'

export default async function PeriodsPage({
  searchParams,
}: { searchParams: Promise<{ periodId?: string }> }) {
  const building = await getActiveBuilding()

  if (!building) {
    return (
      <div className="evk-page">
        <div className="evk-page__head">
          <div>
            <p className="evk-eyebrow">Períodos</p>
            <h1 className="evk-h1">Sin consorcios cargados</h1>
          </div>
        </div>
        <div className="evk-empty">
          <Building2 size={26} strokeWidth={1.9} />
          <p>Agregá un consorcio antes de revisar un período.</p>
          <span>El piloto se configura desde la sección Consorcios.</span>
        </div>
      </div>
    )
  }

  const selected = await getActivePeriod()
  const { periodId } = await searchParams
  const data = await getPeriodReview(building.id, selected, periodId)
  return (
    <PeriodReviewScreen
      key={`${building.id}-${selected.year}-${selected.month}-${data.period?.id ?? 'new'}`}
      data={data}
      approveAction={approvePeriodAction}
      unapproveAction={unapprovePeriodAction}
      currentMonth={selected}
      calculateAction={calculatePeriodAction}
    />
  )
}
