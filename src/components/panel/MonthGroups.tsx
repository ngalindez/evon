import { Card } from '@/components/ds/Card'
import { isFullBillingPeriod } from '@/lib/billing-period'
import { fmtMoney } from '@/lib/format'
import { type BuildingMonthState, coverageLabel, reviewHref } from '@/lib/panel'
import type { getPortfolio } from '@/server/billing/portfolio'
import { ArrowRight, Download } from 'lucide-react'
import Link from 'next/link'

export type MonthRow = Awaited<ReturnType<typeof getPortfolio>>[number] & {
  state: BuildingMonthState
}

const GROUPS: { title: string; states: BuildingMonthState[] }[] = [
  { title: 'Para hacer', states: ['failed', 'review', 'setup', 'calculate'] },
  { title: 'Evon los está calculando', states: ['processing', 'waiting'] },
  { title: 'Mes en curso', states: ['in_course'] },
  { title: 'Listas para las expensas', states: ['ready'] },
]

const BUTTONS: Partial<Record<BuildingMonthState, { label: string; variant: string }>> = {
  review: { label: 'Revisar', variant: 'primary' },
  failed: { label: 'Ver problema', variant: 'secondary' },
  setup: { label: 'Completar', variant: 'secondary' },
  calculate: { label: 'Calcular', variant: 'secondary' },
}

export function plural(count: number, one: string, many: string) {
  return `${count} ${count === 1 ? one : many}`
}

function rowNote({ state, period, unitCount }: MonthRow) {
  const partial =
    period && !isFullBillingPeriod(period) ? `Parcial: ${coverageLabel(period)}` : null
  const lines = period?.warningCount
    ? plural(
        period.warningCount,
        'unidad con lecturas incompletas',
        'unidades con lecturas incompletas',
      )
    : plural(period?.lineCount ?? 0, 'unidad', 'unidades')
  switch (state) {
    case 'failed':
      return period?.error ?? 'No se pudo calcular.'
    case 'review':
      return lines
    case 'setup':
      return unitCount ? 'Faltan los medidores' : 'Faltan las unidades y sus medidores'
    case 'calculate':
      return partial ?? 'Este mes no se calculó'
    case 'processing':
      return 'Calculando ahora'
    case 'waiting':
      return partial ?? 'Te avisamos por email cuando esté para revisar'
    case 'in_course':
      return 'Se calcula cuando termine el mes'
    case 'ready':
      return partial ?? lines
  }
}

function RowAction({ row, href }: { row: MonthRow; href: string }) {
  const button = BUTTONS[row.state]
  if (button) {
    return (
      <Link
        className={`evon-btn evon-btn--${button.variant} evon-btn--sm`}
        href={row.state === 'setup' ? `/buildings/${row.id}` : href}
      >
        {button.label}
        <ArrowRight size={15} />
      </Link>
    )
  }
  if (row.state === 'processing') return null
  if (row.state === 'ready') {
    return (
      <>
        {row.period && row.period.lineCount > 0 && (
          <a
            href={`/api/periods/${row.period.id}/csv`}
            download
            className="evon-btn evon-btn--ghost evon-btn--sm"
            aria-label={`Descargar CSV de ${row.name}`}
          >
            <Download size={15} />
            CSV
          </a>
        )}
        <Link className="evon-btn evon-btn--secondary evon-btn--sm" href={href}>
          Ver importes
        </Link>
      </>
    )
  }
  return (
    <Link className="evk-text-link" href={href}>
      {row.state === 'waiting' ? 'Calcular ahora' : 'Ver'}
    </Link>
  )
}

export function MonthGroups({
  rows,
  year,
  month,
}: { rows: MonthRow[]; year: number; month: number }) {
  return GROUPS.map(({ title, states }) => {
    const grouped = rows
      .filter((row) => states.includes(row.state))
      .sort((a, b) => states.indexOf(a.state) - states.indexOf(b.state))
    if (grouped.length === 0) return null
    return (
      <Card key={title} title={`${title} (${grouped.length})`}>
        <ul className="evk-task-list">
          {grouped.map((row) => (
            <li key={row.id}>
              <div>
                <strong>
                  <Link className="evk-table-link" href={`/buildings/${row.id}`}>
                    {row.name}
                  </Link>
                </strong>
                <span className={row.state === 'failed' ? 'evk-note-danger' : undefined}>
                  {rowNote(row)}
                </span>
              </div>
              <div className="evk-task-list__end">
                {row.period && (row.state === 'review' || row.state === 'ready') && (
                  <b className="evk-task-list__amount">{fmtMoney(Number(row.period.total))}</b>
                )}
                <RowAction row={row} href={reviewHref(row.id, year, month, row.period?.id)} />
              </div>
            </li>
          ))}
        </ul>
      </Card>
    )
  })
}
