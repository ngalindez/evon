'use client'

import type { CalculatePeriodResult, PeriodMutationResult } from '@/app/(panel)/periods/actions'
import { Alert } from '@/components/ds/Alert'
import { Badge } from '@/components/ds/Badge'
import { Button } from '@/components/ds/Button'
import { Card } from '@/components/ds/Card'
import { Tag } from '@/components/ds/Tag'
import { usePanelChrome } from '@/components/panel/PanelChromeProvider'
import { TableScroll } from '@/components/panel/TableScroll'
import { argentinaClock, isFullBillingPeriod } from '@/lib/billing-period'
import { fmtMoney, fmtNum } from '@/lib/format'
import { type StepPhase, getPeriodPageTitle, getPeriodStepPhases } from '@/lib/period-steps'
import type { PeriodReview } from '@/server/billing'
import type { PeriodStatus } from '@prisma/client'
import {
  Calculator,
  CalendarDays,
  Check,
  CheckCircle2,
  Cpu,
  Download,
  History,
  Undo2,
} from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'

type ApproveAction = (formData: FormData) => Promise<PeriodMutationResult>
type UnapproveAction = (formData: FormData) => Promise<PeriodMutationResult>

const STATUS_LABEL: Record<NonNullable<PeriodReview['period']>['status'], string> = {
  open: 'Abierto',
  processing: 'Procesando',
  pending_review: 'En revisión',
  approved: 'Aprobado',
  exported: 'Exportado',
  failed: 'Falló',
}

const MONTH_LABELS = [
  'Enero',
  'Febrero',
  'Marzo',
  'Abril',
  'Mayo',
  'Junio',
  'Julio',
  'Agosto',
  'Septiembre',
  'Octubre',
  'Noviembre',
  'Diciembre',
]

type Props = {
  data: PeriodReview
  approveAction: ApproveAction
  unapproveAction: UnapproveAction
  currentMonth: { year: number; month: number }
  calculateAction: (formData: FormData) => Promise<CalculatePeriodResult>
}

function stepClass(phase: StepPhase): string {
  if (phase === 'done') return 'evk-step is-done'
  if (phase === 'current') return 'evk-step is-current'
  return 'evk-step'
}

function PeriodStepBar({ status }: { status: PeriodStatus | null }) {
  const steps = getPeriodStepPhases(status)
  const labels = { lectura: 'Lectura', revision: 'Revisión', importar: 'Importar' }

  return (
    <div className="evk-steps">
      {(['lectura', 'revision', 'importar'] as const).map((step, index) => (
        <span key={step} className={stepClass(steps[step])}>
          {steps[step] === 'done' && <Check size={14} strokeWidth={2.2} />}
          {steps[step] === 'done' ? '' : `${index + 1} · `}
          {labels[step]}
        </span>
      ))}
    </div>
  )
}

export function PeriodReviewScreen({
  data,
  approveAction,
  unapproveAction,
  currentMonth,
  calculateAction,
}: Props) {
  const router = useRouter()
  const [isCalculating, startCalculate] = useTransition()
  const [calculateError, setCalculateError] = useState<string | null>(null)
  const { adjustPendingPeriodCount } = usePanelChrome()
  const { building, period, rows, totals } = data
  const [periodStatus, setPeriodStatus] = useState<PeriodStatus | null>(period?.status ?? null)
  const [isApproving, startApprove] = useTransition()
  const [isUnapproving, startUnapprove] = useTransition()
  const [approveError, setApproveError] = useState<string | null>(null)
  const [unapproveError, setUnapproveError] = useState<string | null>(null)

  useEffect(() => setPeriodStatus(period?.status ?? null), [period?.status])

  const isApproved = periodStatus === 'approved' || periodStatus === 'exported'
  const canApprove = periodStatus === 'pending_review'
  const canUnapprove = periodStatus === 'approved' && period != null && isFullBillingPeriod(period)
  const canDownload = (isApproved || canApprove) && rows.some((row) => row.amount != null)
  const totalKwh = rows.reduce(
    (sum, row) => sum + (row.kwh == null ? 0 : Number.parseFloat(row.kwh)),
    0,
  )
  const totalAmount = rows.reduce(
    (sum, row) => sum + (row.amount == null ? 0 : Number.parseFloat(row.amount)),
    0,
  )
  const pricedDays = new Set(rows.flatMap((row) => row.dailyBreakdown.map((day) => day.date))).size
  const incompleteRowCount = rows.filter((row) => row.warning != null).length
  const periodMonthLabel = `${MONTH_LABELS[currentMonth.month - 1]} ${currentMonth.year}`
  const coverage =
    period && (isApproved || canApprove)
      ? `${argentinaClock(new Date(period.periodStart)).getUTCDate()} al ${argentinaClock(new Date(new Date(period.periodEnd).getTime() - 1)).getUTCDate()} de ${MONTH_LABELS[period.month - 1].toLowerCase()} de ${period.year}`
      : null

  function periodFormData(): FormData {
    const formData = new FormData()
    formData.set('buildingId', building.id)
    formData.set('year', String(currentMonth.year))
    formData.set('month', String(currentMonth.month))
    if (period) formData.set('periodId', period.id)
    return formData
  }

  function handleCalculate() {
    setCalculateError(null)
    startCalculate(async () => {
      const result = await calculateAction(periodFormData())
      if (!result.ok) return setCalculateError(result.error)
      router.push(`/periods?periodId=${encodeURIComponent(result.periodId)}`)
      router.refresh()
    })
  }

  function handleApprove() {
    setApproveError(null)
    startApprove(async () => {
      const result = await approveAction(periodFormData())
      if (!result.ok) return setApproveError(result.error)
      setPeriodStatus(result.periodStatus)
      adjustPendingPeriodCount(result.pendingPeriodDelta)
    })
  }

  function handleUnapprove() {
    setUnapproveError(null)
    startUnapprove(async () => {
      const result = await unapproveAction(periodFormData())
      if (!result.ok) return setUnapproveError(result.error)
      setPeriodStatus(result.periodStatus)
      adjustPendingPeriodCount(result.pendingPeriodDelta)
    })
  }

  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">
            {building.name} · Período · {periodMonthLabel}
          </p>
          <h1 className="evk-h1">{getPeriodPageTitle(periodStatus)}</h1>
        </div>
        <PeriodStepBar status={periodStatus} />
      </div>

      <Card className="evk-period-calculate">
        <div className="evk-period-calculate__main">
          <div className="evk-period-calculate__copy">
            <h2>Consumo del mes</h2>
            <p>
              Calculá los días completos con las lecturas guardadas. El resultado queda aprobado y
              listo para descargar.
            </p>
            {coverage && (
              <span className="evk-period-calculate__coverage">
                <CalendarDays size={15} aria-hidden="true" /> Calculado: {coverage}
              </span>
            )}
          </div>
          <div className="evk-period-calculate__actions">
            <Button
              type="button"
              iconLeft={<Calculator size={17} aria-hidden="true" />}
              loading={isCalculating}
              disabled={isCalculating || periodStatus === 'processing'}
              onClick={handleCalculate}
            >
              {isCalculating ? 'Calculando…' : 'Calcular período'}
            </Button>
            <Link href="/periods/history" className="evon-btn evon-btn--ghost evon-btn--sm">
              <History size={15} aria-hidden="true" /> Ver cálculos anteriores
            </Link>
          </div>
        </div>
        {(calculateError || periodStatus === 'failed') && (
          <Alert
            tone="danger"
            title="No se pudo calcular el período"
            className="evk-period-calculate__error"
          >
            {calculateError ?? period?.error ?? 'El cálculo falló'}
          </Alert>
        )}
      </Card>
      {(isApproved || canApprove) && incompleteRowCount > 0 && (
        <Alert tone="warning" title="Período calculado con lecturas faltantes">
          {incompleteRowCount === 1
            ? 'Una unidad tiene dispositivos excluidos del total.'
            : `${incompleteRowCount} unidades tienen dispositivos excluidos del total.`}
        </Alert>
      )}
      {approveError && (
        <Alert tone="danger" title="No se pudo aprobar el período">
          {approveError}
        </Alert>
      )}
      {unapproveError && (
        <Alert tone="danger" title="No se pudo deshacer la aprobación">
          {unapproveError}
        </Alert>
      )}
      {periodStatus === 'approved' && (
        <Alert tone="success" title="Período aprobado">
          El CSV conserva los consumos y las tarifas diarias calculadas durante el cierre.
        </Alert>
      )}
      {periodStatus === 'exported' && (
        <Alert tone="success" title="Período exportado">
          El CSV ya fue importado en tu software de expensas. Este período no se puede modificar.
        </Alert>
      )}

      <div className="evk-runbar">
        <div className="evk-runbar__metrics">
          <div>
            <span className="evk-runbar__k">Consumo total</span>
            <span className="evk-runbar__v evk-mono">{fmtNum(totalKwh)} kWh</span>
          </div>
          <div>
            <span className="evk-runbar__k">Días valorizados</span>
            <span className="evk-runbar__v evk-mono">{pricedDays || '—'}</span>
          </div>
          <div className="evk-runbar__total">
            <span className="evk-runbar__k">Total a cobrar</span>
            <span className="evk-runbar__v evk-runbar__big evk-mono">{fmtMoney(totalAmount)}</span>
          </div>
        </div>
      </div>

      <Card
        title="Detalle por unidad funcional"
        subtitle={
          period
            ? `${totals.withReading} de ${totals.total} unidades con lectura · estado: ${STATUS_LABEL[periodStatus ?? period.status]}`
            : `${totals.total} unidades · sin cierre todavía`
        }
        footer={
          <>
            {period ? (
              <a href={`/api/periods/${period.id}/csv`} download style={{ textDecoration: 'none' }}>
                <Button
                  type="button"
                  variant="secondary"
                  iconLeft={<Download size={17} strokeWidth={1.9} />}
                  disabled={!canDownload}
                >
                  Descargar CSV
                </Button>
              </a>
            ) : (
              <Button type="button" variant="secondary" disabled>
                Descargar CSV
              </Button>
            )}
            <Button
              type="button"
              iconLeft={<CheckCircle2 size={17} strokeWidth={1.9} />}
              disabled={!canApprove}
              loading={isApproving}
              onClick={handleApprove}
            >
              {isApproved ? 'Período aprobado' : 'Aprobar e importar'}
            </Button>
            {canUnapprove && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                iconLeft={<Undo2 size={17} strokeWidth={1.9} />}
                loading={isUnapproving}
                onClick={handleUnapprove}
                aria-label="Deshacer aprobación"
                title="Deshacer aprobación"
              />
            )}
            <span className="evk-foot-note">{coverage && `Cobertura: ${coverage}.`}</span>
          </>
        }
      >
        <TableScroll label="Tabla de consumos">
          <table className="evk-table">
            <thead>
              <tr>
                <th>UF</th>
                <th>Dispositivos</th>
                <th className="num">Consumo</th>
                <th className="num">Importe</th>
                <th>Desglose diario</th>
                <th>Estado</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr
                  key={row.unitId}
                  className={row.warning != null || row.kwh == null ? 'is-missing' : ''}
                >
                  <td className="evk-table__uf">{row.uf}</td>
                  <td>
                    {row.devices.map((device) => (
                      <div key={device.id}>
                        <Tag mono icon={<Cpu size={14} strokeWidth={1.9} />}>
                          {device.providerDeviceId}
                        </Tag>{' '}
                        <span className="evk-mono">
                          {device.kwh == null
                            ? '—'
                            : `${fmtNum(Number.parseFloat(device.kwh))} kWh`}
                        </span>
                      </div>
                    ))}
                  </td>
                  <td className="num evk-mono strong">
                    {row.kwh == null ? '—' : fmtNum(Number.parseFloat(row.kwh))}
                  </td>
                  <td className="num evk-mono strong">
                    {row.amount == null ? '—' : fmtMoney(Number.parseFloat(row.amount))}
                  </td>
                  <td>
                    {row.dailyBreakdown.length === 0 ? (
                      '—'
                    ) : (
                      <details>
                        <summary>{row.dailyBreakdown.length} días</summary>
                        {row.dailyBreakdown.map((day) => (
                          <div key={day.date} className="evk-mono">
                            {day.date}: {day.kwh} kWh × ${day.pricePerKwh} = ${day.subtotal}
                          </div>
                        ))}
                      </details>
                    )}
                  </td>
                  <td>
                    {row.warning != null ? (
                      <Badge tone="warning" dot title={row.warning}>
                        Lecturas incompletas
                      </Badge>
                    ) : row.kwh == null ? (
                      <Badge tone="danger" dot>
                        Sin lectura
                      </Badge>
                    ) : (
                      <Badge tone="success" dot>
                        Validado
                      </Badge>
                    )}
                  </td>
                </tr>
              ))}
              {rows.length === 0 && (
                <tr>
                  <td colSpan={6} style={{ textAlign: 'center', padding: '32px 0' }}>
                    Sin unidades cargadas en este consorcio todavía.
                  </td>
                </tr>
              )}
            </tbody>
            {rows.length > 0 && (
              <tfoot>
                <tr>
                  <td colSpan={2}>Total del período · {totals.withReading} unidades</td>
                  <td className="num evk-mono strong">{fmtNum(totalKwh)}</td>
                  <td className="num evk-mono strong">{fmtMoney(totalAmount)}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </TableScroll>
      </Card>
    </div>
  )
}
