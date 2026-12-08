'use client'

import type {
  CalculatePeriodResult,
  DiscardPeriodResult,
  PeriodMutationResult,
} from '@/app/(panel)/periods/actions'
import { Alert } from '@/components/ds/Alert'
import { Badge } from '@/components/ds/Badge'
import { Button } from '@/components/ds/Button'
import { Card } from '@/components/ds/Card'
import { coversAvailableDays, isFullBillingPeriod } from '@/lib/billing-period'
import { fmtMoney, fmtNum } from '@/lib/format'
import {
  type BuildingMonthState,
  PERIOD_STATUS,
  buildingMonthState,
  coverageLabel,
  monthKey,
  monthLabel,
  monthPhase,
  reviewHref,
} from '@/lib/panel'
import type { PeriodReview, PeriodReviewRow } from '@/server/billing'
import type { PeriodStatus } from '@prisma/client'
import { Calculator, CheckCircle2, ChevronDown } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { Fragment, useEffect, useState, useTransition } from 'react'
import { DownloadMenu } from './DownloadMenu'
import { MonthNav } from './MonthNav'
import { usePanelChrome } from './PanelChromeProvider'
import { TableScroll } from './TableScroll'

type Props = {
  data: PeriodReview
  approveAction: (formData: FormData) => Promise<PeriodMutationResult>
  unapproveAction: (formData: FormData) => Promise<PeriodMutationResult>
  currentMonth: { year: number; month: number }
  monthBounds: { min: string; max: string }
  calculateAction: (formData: FormData) => Promise<CalculatePeriodResult>
  discardAction: (formData: FormData) => Promise<DiscardPeriodResult>
}

const STATE_TEXT: Record<Exclude<BuildingMonthState, 'failed'>, string> = {
  ready: 'Cargá estos importes en las expensas de cada unidad.',
  review: 'Revisá los importes y aprobalos para pasarlos a las expensas.',
  processing: 'Estamos calculando los importes.',
  setup: 'Faltan las unidades o sus medidores.',
  in_course:
    'El mes todavía no terminó. Evon lo calcula cuando cierre. Si necesitás un adelanto, podés calcular los días que ya pasaron: queda aprobado sin revisión.',
  waiting:
    'Evon lo calcula en los próximos días y te avisa por email. Si no querés esperar, calculalo ahora: queda aprobado sin revisión.',
  calculate: 'Este mes no se calculó. Al calcularlo, queda aprobado sin revisión.',
}

const CALCULATE_LABEL = {
  failed: 'Volver a calcular',
  in_course: 'Calcular días disponibles',
  waiting: 'Calcular ahora',
  calculate: 'Calcular',
}

function UnitDetail({ row }: { row: PeriodReviewRow }) {
  const days = row.dailyBreakdown.filter((day) => Number(day.kwh) > 0)
  return (
    <div className="evk-unit-detail">
      {[...row.notes.unbilled, ...row.notes.grouped].map((note) => (
        <p key={note}>{note}</p>
      ))}
      {days.length > 0 ? (
        <table className="evk-breakdown">
          <caption>Días con consumo</caption>
          <thead>
            <tr>
              <th>Día</th>
              <th className="num">kWh</th>
              <th className="num">$ / kWh</th>
              <th className="num">Importe</th>
            </tr>
          </thead>
          <tbody>
            {days.map((day) => (
              <tr key={day.date}>
                <td>{day.date.split('-').reverse().join('/')}</td>
                <td className="num">{fmtNum(Number(day.kwh), 2)}</td>
                <td className="num">{fmtNum(Number(day.pricePerKwh), 2)}</td>
                <td className="num">{fmtMoney(Number(day.subtotal))}</td>
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p>No registró consumo este mes.</p>
      )}
      <div className="evk-actions">
        {row.devices.map((device) => (
          <Link key={device.id} href={`/devices/${device.id}`} className="evk-text-link">
            Ver medidor {device.providerDeviceId}
          </Link>
        ))}
      </div>
    </div>
  )
}

export function PeriodReviewScreen({
  data,
  approveAction,
  unapproveAction,
  currentMonth,
  monthBounds,
  calculateAction,
  discardAction,
}: Props) {
  const router = useRouter()
  const { building, period, rows, totals } = data
  const { adjustPendingPeriodCount } = usePanelChrome()
  const [status, setStatus] = useState<PeriodStatus | null>(period?.status ?? null)
  const [busy, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [openUnit, setOpenUnit] = useState<string | null>(null)
  useEffect(() => setStatus(period?.status ?? null), [period?.status])
  const ready = status === 'approved' || status === 'exported'
  const calculated = ready || status === 'pending_review'
  const partial = period != null && calculated && !isFullBillingPeriod(period)
  const upToDate = partial && coversAvailableDays(period, new Date())
  const unbilled = rows.filter((row) => row.notes.unbilled.length > 0)
  const grouped = rows.filter((row) => row.notes.grouped.length > 0)
  const month = monthKey(currentMonth.year, currentMonth.month)
  const deviceCount = rows.reduce((sum, row) => sum + row.devices.length, 0)
  const state = ready
    ? 'ready'
    : buildingMonthState({
        unitCount: rows.length,
        deviceCount,
        phase: monthPhase(month),
        period: period && status && { status, isFull: isFullBillingPeriod(period) },
      })

  function formData() {
    const form = new FormData()
    form.set('buildingId', building.id)
    form.set('year', String(currentMonth.year))
    form.set('month', String(currentMonth.month))
    if (period) form.set('periodId', period.id)
    return form
  }

  function calculate() {
    setError(null)
    start(async () => {
      try {
        const result = await calculateAction(formData())
        if (!result.ok) return setError(result.error)
        router.push(reviewHref(building.id, currentMonth.year, currentMonth.month, result.periodId))
        router.refresh()
      } catch {
        setError('No se pudo calcular. Intentá nuevamente.')
      }
    })
  }

  function discard() {
    if (
      !window.confirm('¿Descartar este cálculo parcial? Vuelve a como estaba antes de calcularlo.')
    )
      return
    setError(null)
    start(async () => {
      try {
        const result = await discardAction(formData())
        if (!result.ok) return setError(result.error)
        router.push(reviewHref(building.id, currentMonth.year, currentMonth.month))
        router.refresh()
      } catch {
        setError('No se pudo descartar. Intentá nuevamente.')
      }
    })
  }

  function changeApproval(action: Props['approveAction']) {
    setError(null)
    start(async () => {
      try {
        const result = await action(formData())
        if (!result.ok) return setError(result.error)
        setStatus(result.periodStatus)
        adjustPendingPeriodCount(result.pendingPeriodDelta)
        router.refresh()
      } catch {
        setError('No se pudo guardar el cambio. Intentá nuevamente.')
      }
    })
  }

  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <Link href={`/periods?month=${month}`} className="evk-back-link evk-eyebrow">
            ← Todos los consorcios
          </Link>
          <h1 className="evk-h1">{building.name}</h1>
          <p className="evk-lead">
            Expensas de {monthLabel(currentMonth.year, currentMonth.month)}
          </p>
        </div>
        <MonthNav
          month={month}
          bounds={monthBounds}
          path="/periods/review"
          query={{ buildingId: building.id }}
        />
      </div>

      <section className="evk-settle" aria-label="Estado de la liquidación">
        <div className="evk-settle__copy">
          {status && status !== 'open' && (
            <Badge tone={PERIOD_STATUS[status].tone} dot>
              {PERIOD_STATUS[status].label}
            </Badge>
          )}
          {calculated && <p className="evk-settle__total">{fmtMoney(Number(totals.amount))}</p>}
          <p className="evk-settle__text">
            {state === 'failed'
              ? (period?.error ?? 'Intentá calcular nuevamente.')
              : STATE_TEXT[state]}
          </p>
          {partial && (
            <p className="evk-settle__text">
              Parcial: {coverageLabel(period)}. No reemplaza al mes completo: cuidá no cargar el
              mismo consumo dos veces.
            </p>
          )}
        </div>
        <div className="evk-settle__actions">
          {state === 'ready' ? (
            <>
              {period && rows.length > 0 && <DownloadMenu periodId={period.id} />}
              {status === 'approved' && !partial && (
                <Button
                  variant="ghost"
                  size="sm"
                  loading={busy}
                  onClick={() => changeApproval(unapproveAction)}
                >
                  Volver a revisión
                </Button>
              )}
              {partial && !upToDate && (
                <Button variant="ghost" size="sm" loading={busy} onClick={calculate}>
                  Calcular con los días disponibles
                </Button>
              )}
              {upToDate && (
                <Button variant="ghost" size="sm" loading={busy} onClick={discard}>
                  Descartar cálculo
                </Button>
              )}
            </>
          ) : state === 'review' ? (
            <Button
              loading={busy}
              iconLeft={<CheckCircle2 size={17} />}
              onClick={() => changeApproval(approveAction)}
            >
              Aprobar
            </Button>
          ) : state === 'processing' ? (
            <Button variant="secondary" onClick={() => router.refresh()}>
              Actualizar
            </Button>
          ) : state === 'setup' ? (
            <Link
              href={`/buildings/${building.id}`}
              className="evon-btn evon-btn--primary evon-btn--md"
            >
              Completar consorcio
            </Link>
          ) : (
            <Button
              loading={busy}
              disabled={deviceCount === 0}
              iconLeft={<Calculator size={17} />}
              onClick={calculate}
            >
              {CALCULATE_LABEL[state]}
            </Button>
          )}
        </div>
      </section>

      {error && (
        <Alert tone="danger" title="No se pudo completar">
          {error}
        </Alert>
      )}
      {unbilled.length > 0 && calculated && (
        <Alert
          tone="warning"
          title={`Consumo sin cobrar: ${unbilled.map((row) => row.uf).join(', ')}`}
        >
          Algún medidor de estas unidades quedó fuera del importe, así que el cargo puede estar por
          debajo del consumo real.{' '}
          <Link href={`/devices?buildingId=${building.id}`} className="evk-text-link">
            Ver lecturas
          </Link>
        </Alert>
      )}
      {grouped.length > 0 && calculated && (
        <Alert tone="info" title={`Días agrupados: ${grouped.map((row) => row.uf).join(', ')}`}>
          Faltaron algunas lecturas diarias, pero el consumo se cobró completo: esos días aparecen
          juntos en el detalle de la unidad.
        </Alert>
      )}

      {calculated && period && (
        <Card>
          <TableScroll label="Importe por unidad">
            <table className="evk-table evk-charges">
              <thead>
                <tr>
                  <th>Unidad</th>
                  <th>Propietario</th>
                  <th className="num">kWh</th>
                  <th className="num">Importe</th>
                  <th>
                    <span className="evk-sr-only">Detalle</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((row) => {
                  const open = openUnit === row.unitId
                  const missing = row.notes.unbilled.length > 0
                  const zero = Number(row.amount ?? 0) === 0 && !missing
                  return (
                    <Fragment key={row.unitId}>
                      <tr className={missing ? 'is-missing' : zero ? 'is-zero' : ''}>
                        <td className="evk-table__uf">{row.uf}</td>
                        <td>{row.ownerName ?? '—'}</td>
                        <td className="num evk-mono">{fmtNum(Number(row.kwh ?? 0), 2)}</td>
                        <td className="num evk-mono strong">{fmtMoney(Number(row.amount ?? 0))}</td>
                        <td className="num">
                          <button
                            type="button"
                            className="evk-unit-toggle"
                            aria-expanded={open}
                            onClick={() => setOpenUnit(open ? null : row.unitId)}
                          >
                            Detalle
                            <ChevronDown size={14} aria-hidden="true" />
                          </button>
                        </td>
                      </tr>
                      {open && (
                        <tr className="evk-unit-detail-row">
                          <td colSpan={5}>
                            <UnitDetail row={row} />
                          </td>
                        </tr>
                      )}
                    </Fragment>
                  )
                })}
              </tbody>
              <tfoot>
                <tr>
                  <td colSpan={2}>Total</td>
                  <td className="num evk-mono">{fmtNum(Number(totals.kwh), 2)}</td>
                  <td className="num evk-mono">{fmtMoney(Number(totals.amount))}</td>
                  <td />
                </tr>
              </tfoot>
            </table>
          </TableScroll>
        </Card>
      )}
    </div>
  )
}
