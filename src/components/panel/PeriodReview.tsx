'use client'

import type { CalculatePeriodResult, PeriodMutationResult } from '@/app/(panel)/periods/actions'
import { Alert } from '@/components/ds/Alert'
import { Badge } from '@/components/ds/Badge'
import { Button } from '@/components/ds/Button'
import { Card } from '@/components/ds/Card'
import { Stat } from '@/components/ds/Stat'
import { isFullBillingPeriod } from '@/lib/billing-period'
import { fmtMoney, fmtNum } from '@/lib/format'
import { PERIOD_STATUS, coverageLabel, monthLabel, reviewHref } from '@/lib/panel'
import type { PeriodReview } from '@/server/billing'
import type { PeriodStatus } from '@prisma/client'
import { Calculator, CheckCircle2, Download } from 'lucide-react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useEffect, useState, useTransition } from 'react'
import { usePanelChrome } from './PanelChromeProvider'
import { TableScroll } from './TableScroll'

type Props = {
  data: PeriodReview
  approveAction: (formData: FormData) => Promise<PeriodMutationResult>
  unapproveAction: (formData: FormData) => Promise<PeriodMutationResult>
  currentMonth: { year: number; month: number }
  calculateAction: (formData: FormData) => Promise<CalculatePeriodResult>
}

export function PeriodReviewScreen({
  data,
  approveAction,
  unapproveAction,
  currentMonth,
  calculateAction,
}: Props) {
  const router = useRouter()
  const { building, period, rows, totals } = data
  const { adjustPendingPeriodCount } = usePanelChrome()
  const [status, setStatus] = useState<PeriodStatus | null>(period?.status ?? null)
  const [busy, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [onlyWarnings, setOnlyWarnings] = useState(false)
  useEffect(() => setStatus(period?.status ?? null), [period?.status])
  const calculated = status === 'approved' || status === 'exported' || status === 'pending_review'
  const ready = status === 'approved' || status === 'exported'
  const warnings = rows.filter((row) => row.warning != null)
  const shown = onlyWarnings ? warnings : rows
  const label = monthLabel(currentMonth.year, currentMonth.month)
  const hasDevices = rows.some((row) => row.devices.length > 0)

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
          <Link href={`/periods?buildingId=${building.id}`} className="evk-back-link evk-eyebrow">
            ← Liquidaciones de {building.name}
          </Link>
          <h1 className="evk-h1">{label}</h1>
          <p className="evk-lead">
            {building.name} · {building.distribuidora}
          </p>
        </div>
        <Badge tone={status ? PERIOD_STATUS[status].tone : 'neutral'} dot>
          {status ? PERIOD_STATUS[status].label : 'Sin calcular'}
        </Badge>
      </div>
      <Card className="evk-period-calculate">
        <div className="evk-period-calculate__main">
          <div className="evk-period-calculate__copy">
            <p className="evk-eyebrow">
              {ready
                ? 'Siguiente paso · Expensas'
                : status === 'pending_review'
                  ? 'Siguiente paso · Revisión'
                  : 'Siguiente paso · Cálculo'}
            </p>
            <h2>
              {ready
                ? 'Descargá los cargos para las expensas'
                : status === 'pending_review'
                  ? 'Revisá los importes por unidad'
                  : status === 'processing'
                    ? 'Estamos calculando los cargos'
                    : 'Calculá los cargos de este mes'}
            </h2>
            <p>
              {ready
                ? 'Usá el CSV para cargar los importes en tu sistema de expensas. La cobranza queda a cargo de tu administración.'
                : status === 'pending_review'
                  ? 'Verificá los consumos y las observaciones. Cuando esté todo revisado, aprobá la liquidación.'
                  : status === 'processing'
                    ? 'Actualizá esta pantalla para consultar el resultado.'
                    : 'Se usan las lecturas guardadas y la tarifa de cada día completo. El cálculo manual queda aprobado automáticamente y listo para descargar.'}
            </p>
            {period && calculated && (
              <span className="evk-period-calculate__coverage">
                {isFullBillingPeriod(period) ? 'Mes completo' : 'Liquidación parcial'} ·{' '}
                {coverageLabel(period)}
              </span>
            )}
          </div>
          <div className="evk-period-calculate__actions">
            {ready && period && rows.length > 0 ? (
              <a
                className="evon-btn evon-btn--primary evon-btn--md"
                href={`/api/periods/${period.id}/csv`}
                download
              >
                <Download size={17} />
                Descargar CSV para expensas
              </a>
            ) : status === 'pending_review' ? (
              <Button
                loading={busy}
                iconLeft={<CheckCircle2 size={17} />}
                onClick={() => changeApproval(approveAction)}
              >
                Aprobar liquidación
              </Button>
            ) : status === 'processing' ? (
              <Button variant="secondary" onClick={() => router.refresh()}>
                Actualizar estado
              </Button>
            ) : (
              <Button
                loading={busy}
                disabled={!hasDevices}
                iconLeft={<Calculator size={17} />}
                onClick={calculate}
              >
                Calcular y aprobar
              </Button>
            )}
            <Link
              href={`/buildings/${building.id}`}
              className="evon-btn evon-btn--ghost evon-btn--sm"
            >
              Ver consorcio
            </Link>
          </div>
        </div>
      </Card>
      {!hasDevices && (
        <Alert tone="warning" title="Falta configurar las unidades y sus medidores">
          <Link href={`/buildings/${building.id}`} className="evk-text-link">
            Completá la configuración del consorcio
          </Link>{' '}
          antes de calcular.
        </Alert>
      )}
      {(error || status === 'failed') && (
        <Alert tone="danger" title="No se pudo completar la liquidación">
          {error ?? period?.error ?? 'Intentá calcular nuevamente.'}
        </Alert>
      )}
      {warnings.length > 0 && calculated && (
        <Alert
          tone="warning"
          title={`${warnings.length} ${warnings.length === 1 ? 'unidad con lecturas incompletas' : 'unidades con lecturas incompletas'}`}
        >
          Los medidores sin datos suficientes quedaron fuera del importe. Revisá las observaciones
          antes de llevar estos cargos a las expensas.{' '}
          <Link href={`/devices?buildingId=${building.id}`} className="evk-text-link">
            Ver lecturas del consorcio →
          </Link>
        </Alert>
      )}
      {calculated && (
        <div className="evk-stats evk-stats--three">
          <Card padded>
            <Stat label="Total para expensas · ARS" value={fmtMoney(Number(totals.amount))} mono />
          </Card>
          <Card padded>
            <Stat label="Consumo liquidado" value={fmtNum(Number(totals.kwh), 2)} unit="kWh" />
          </Card>
          <Card padded>
            <Stat
              label="Unidades incluidas"
              value={rows.length}
              footnote={
                warnings.length
                  ? `${warnings.length} con observaciones`
                  : 'Incluye unidades con importe cero'
              }
            />
          </Card>
        </div>
      )}
      <Card
        title={calculated ? 'Importe por unidad funcional' : 'Unidades a liquidar'}
        subtitle={
          calculated
            ? 'Estos son los cargos del CSV. Abrí el detalle para consultar el cálculo.'
            : 'Los importes aparecen después de calcular. Todavía no hay cargos generados.'
        }
        action={
          calculated && warnings.length > 0 ? (
            <label className="evk-check">
              <input
                type="checkbox"
                checked={onlyWarnings}
                onChange={(event) => setOnlyWarnings(event.target.checked)}
              />
              Solo con observaciones
            </label>
          ) : null
        }
      >
        <TableScroll label="Cargos por unidad">
          <table className="evk-table">
            <thead>
              <tr>
                <th>Unidad / propietario</th>
                <th className="num">Consumo kWh</th>
                <th className="num">Importe ARS</th>
                <th>Estado</th>
                <th>Detalle</th>
              </tr>
            </thead>
            <tbody>
              {shown.map((row) => (
                <tr key={row.unitId} className={row.warning ? 'is-missing' : ''}>
                  <td>
                    <Link
                      className="evk-table-link"
                      href={`/buildings/${building.id}/units/${row.unitId}`}
                    >
                      {row.uf}
                    </Link>
                    <span className="evk-cell-note">
                      {row.ownerName ?? 'Sin propietario informado'}
                    </span>
                  </td>
                  <td className="num evk-mono">
                    {calculated && row.kwh != null ? fmtNum(Number(row.kwh), 2) : '—'}
                  </td>
                  <td className="num evk-mono strong">
                    {calculated && row.amount != null ? fmtMoney(Number(row.amount)) : '—'}
                  </td>
                  <td>
                    <Badge
                      tone={
                        !calculated
                          ? 'neutral'
                          : row.warning
                            ? 'warning'
                            : row.devices.length === 0
                              ? 'neutral'
                              : 'success'
                      }
                    >
                      {!calculated
                        ? 'Sin calcular'
                        : row.warning
                          ? 'Revisar lecturas'
                          : row.devices.length === 0
                            ? 'Sin medidor'
                            : 'Calculado'}
                    </Badge>
                  </td>
                  <td>
                    <details className="evk-detail">
                      <summary>Ver detalle</summary>
                      {ready && period && row.amount != null && (
                        <p>
                          <a
                            href={`/api/periods/${period.id}/units/${row.unitId}/pdf`}
                            download
                            className="evk-text-link"
                          >
                            Descargar detalle en PDF
                          </a>
                        </p>
                      )}
                      {row.warning && <p>{row.warning}</p>}
                      <p>Medidores: {row.devices.length || 'sin medidores asignados'}</p>
                      {row.devices.map((device) => (
                        <p key={device.id}>
                          <Link href={`/devices/${device.id}`} className="evk-text-link">
                            {device.providerDeviceId} →
                          </Link>
                        </p>
                      ))}
                      {row.dailyBreakdown.length > 0 && (
                        <table className="evk-breakdown">
                          <caption>Tarifa y consumo de cada día</caption>
                          <thead>
                            <tr>
                              <th>Día</th>
                              <th>kWh</th>
                              <th>ARS/kWh</th>
                              <th>Subtotal ARS</th>
                            </tr>
                          </thead>
                          <tbody>
                            {row.dailyBreakdown.map((day) => (
                              <tr key={day.date}>
                                <td>{day.date}</td>
                                <td>{fmtNum(Number(day.kwh), 2)}</td>
                                <td>{fmtNum(Number(day.pricePerKwh), 6)}</td>
                                <td>{fmtNum(Number(day.subtotal), 6)}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      )}
                    </details>
                  </td>
                </tr>
              ))}
              {shown.length === 0 && (
                <tr>
                  <td colSpan={5}>
                    No hay unidades para mostrar.{' '}
                    <Link className="evk-text-link" href={`/buildings/${building.id}/units/new`}>
                      Agregar unidad
                    </Link>
                  </td>
                </tr>
              )}
            </tbody>
            {calculated && (
              <tfoot>
                <tr>
                  <td>Total de la liquidación</td>
                  <td className="num evk-mono">{fmtNum(Number(totals.kwh), 2)}</td>
                  <td className="num evk-mono">{fmtMoney(Number(totals.amount))}</td>
                  <td colSpan={2} />
                </tr>
              </tfoot>
            )}
          </table>
        </TableScroll>
      </Card>
      {calculated && (
        <details className="evk-secondary-actions">
          <summary>Opciones de la liquidación</summary>
          <div className="evk-actions">
            {period && !isFullBillingPeriod(period) && (
              <Button variant="secondary" loading={busy} onClick={calculate}>
                Calcular días disponibles
              </Button>
            )}
            {status === 'approved' && period && isFullBillingPeriod(period) && (
              <Button
                variant="secondary"
                loading={busy}
                onClick={() => changeApproval(unapproveAction)}
              >
                Volver a revisión
              </Button>
            )}
            <Link href={`/periods?buildingId=${building.id}`} className="evk-text-link">
              Ver otras liquidaciones
            </Link>
          </div>
          <p className="evk-note">
            Un cálculo parcial no reemplaza la liquidación del mes completo. Revisá las fechas para
            evitar cargar el mismo consumo dos veces.
          </p>
        </details>
      )}
    </div>
  )
}
