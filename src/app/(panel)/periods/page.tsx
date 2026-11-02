import { Alert } from '@/components/ds/Alert'
import { MonthGroups, type MonthRow, plural } from '@/components/panel/MonthGroups'
import { MonthNav } from '@/components/panel/MonthNav'
import { billingPeriodWindow, isFullBillingPeriod } from '@/lib/billing-period'
import {
  buildingMonthState,
  monthLabel,
  monthPhase,
  parseMonthKey,
  selectedMonthKey,
} from '@/lib/panel'
import { getMonthBounds, getPortfolio, listUnfinishedMonths } from '@/server/billing/portfolio'
import { Building2 } from 'lucide-react'
import Link from 'next/link'

export default async function PeriodsPage({
  searchParams,
}: { searchParams: Promise<{ month?: string }> }) {
  const month = selectedMonthKey((await searchParams).month)
  const { year, month: monthNumber } = parseMonthKey(month)
  const [portfolio, unfinished, bounds] = await Promise.all([
    getPortfolio(year, monthNumber),
    listUnfinishedMonths(),
    getMonthBounds(),
  ])

  if (portfolio.length === 0) {
    return (
      <div className="evk-page">
        <h1 className="evk-h1">Liquidaciones</h1>
        <div className="evk-empty">
          <Building2 size={28} />
          <p>Todavía no tenés consorcios.</p>
          <span>Agregá el primero con sus unidades y medidores para empezar a liquidar.</span>
          <Link href="/buildings/new" className="evon-btn evon-btn--primary evon-btn--md">
            Agregar consorcio
          </Link>
        </div>
      </div>
    )
  }

  const phase = monthPhase(month)
  const window = billingPeriodWindow(year, monthNumber)
  const rows: MonthRow[] = portfolio
    .filter(
      (building) =>
        building.period ||
        (building.createdAt < window.to && (phase !== 'older' || building.deviceCount > 0)),
    )
    .map((building) => ({
      ...building,
      state: buildingMonthState({
        unitCount: building.unitCount,
        deviceCount: building.deviceCount,
        phase,
        period: building.period && {
          status: building.period.status,
          isFull: isFullBillingPeriod(building.period),
        },
      }),
    }))
  const readyCount = rows.filter((row) => row.state === 'ready').length
  const overdue = rows.reduce((sum, row) => sum + row.overdueCount, 0)
  const otherMonths = unfinished.filter((entry) => entry.key !== month)
  const label = monthLabel(year, monthNumber)

  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <h1 className="evk-h1">Expensas de {label}</h1>
          <p className="evk-lead">
            {phase === 'current'
              ? 'El mes todavía no terminó.'
              : readyCount === rows.length
                ? 'Todos los consorcios están listos.'
                : `${readyCount} de ${plural(rows.length, 'consorcio listo', 'consorcios listos')}.`}
          </p>
        </div>
        <MonthNav month={month} bounds={bounds} path="/periods" />
      </div>

      {otherMonths.length > 0 && (
        <Alert tone="warning">
          También quedó pendiente{' '}
          {otherMonths.map((entry, index) => {
            const other = parseMonthKey(entry.key)
            return (
              <span key={entry.key}>
                {index > 0 && ', '}
                <Link href={`/periods?month=${entry.key}`} className="evk-text-link">
                  {monthLabel(other.year, other.month)} ({entry.count})
                </Link>
              </span>
            )
          })}
          .
        </Alert>
      )}
      {phase !== 'current' && rows.some((row) => !row.hasTariff && row.state !== 'ready') && (
        <Alert tone="warning">
          Todavía no se publicó la tarifa de {label}. Los consorcios se pueden calcular cuando esté
          disponible.
        </Alert>
      )}
      {phase !== 'older' && overdue > 0 && (
        <Alert tone="warning">
          {plural(overdue, 'medidor sin lectura', 'medidores sin lectura')} en las últimas 24 h.{' '}
          <Link href="/devices?attention=1" className="evk-text-link">
            Ver lecturas
          </Link>
        </Alert>
      )}

      <MonthGroups rows={rows} year={year} month={monthNumber} />
    </div>
  )
}
