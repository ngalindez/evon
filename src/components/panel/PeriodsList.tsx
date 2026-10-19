'use client'

import { Badge } from '@/components/ds/Badge'
import { Card } from '@/components/ds/Card'
import { FilterForm } from '@/components/panel/FilterForm'
import { TableScroll } from '@/components/panel/TableScroll'
import { fmtMoney, fmtNum } from '@/lib/format'
import {
  PERIOD_STATUS,
  coverageLabel,
  monthKey,
  monthLabel,
  monthSchema,
  periodStatusSchema,
  reviewHref,
} from '@/lib/panel'
import type { PeriodStatus } from '@prisma/client'
import { ArrowRight, Download, Plus } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

type PeriodRow = {
  id: string
  buildingId: string
  building: { name: string }
  year: number
  month: number
  status: PeriodStatus
  periodStart: Date
  periodEnd: Date
  lineCount: number
  warningCount: number
  totalKwh: string
  totalImporte: string
}

export function PeriodsList({
  buildings,
  periods,
}: {
  buildings: { id: string; name: string }[]
  periods: PeriodRow[]
}) {
  const query = Object.fromEntries(useSearchParams())
  const month = monthSchema.safeParse(query.month)
  const status = periodStatusSchema.safeParse(query.status)
  const rows = periods.filter(
    (p) =>
      (!query.buildingId || p.buildingId === query.buildingId) &&
      (!month.success || monthKey(p.year, p.month) === month.data) &&
      (!status.success || p.status === status.data),
  )
  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">Cargos para expensas</p>
          <h1 className="evk-h1">Liquidaciones</h1>
          <p className="evk-lead">
            Revisá, aprobá y descargá los cargos por unidad. Todos los meses en un solo lugar.
          </p>
        </div>
        <Link
          href={`/periods/new${query.buildingId ? `?buildingId=${encodeURIComponent(query.buildingId)}` : ''}`}
          className="evon-btn evon-btn--primary evon-btn--md"
        >
          <Plus size={17} />
          Nueva liquidación
        </Link>
      </div>
      <FilterForm action="/periods">
        <label>
          Consorcio
          <select name="buildingId" defaultValue={query.buildingId ?? ''} className="evon-select">
            <option value="">Todos los consorcios</option>
            {buildings.map((b) => (
              <option key={b.id} value={b.id}>
                {b.name}
              </option>
            ))}
          </select>
        </label>
        <label>
          Mes
          <input
            type="month"
            name="month"
            defaultValue={month.success ? month.data : ''}
            className="evon-input"
          />
        </label>
        <label>
          Estado
          <select
            name="status"
            defaultValue={status.success ? status.data : ''}
            className="evon-select"
          >
            <option value="">Todos los estados</option>
            {Object.entries(PERIOD_STATUS).map(([key, value]) => (
              <option key={key} value={key}>
                {value.label}
              </option>
            ))}
          </select>
        </label>
      </FilterForm>
      <Card
        title={`${rows.length} ${rows.length === 1 ? 'liquidación' : 'liquidaciones'}`}
        subtitle="El CSV contiene los importes que cargás en tu sistema de expensas."
      >
        {rows.length === 0 ? (
          <div className="evk-empty">
            <p>No hay liquidaciones para esta selección.</p>
            <span>Elegí otro mes o prepará una nueva con las lecturas disponibles.</span>
            <Link href="/periods/new" className="evon-btn evon-btn--primary evon-btn--md">
              Preparar liquidación
            </Link>
          </div>
        ) : (
          <TableScroll label="Liquidaciones">
            <table className="evk-table">
              <thead>
                <tr>
                  <th>Consorcio</th>
                  <th>Fecha</th>
                  <th>Estado</th>
                  <th className="num">Unidades</th>
                  <th className="num">Consumo</th>
                  <th className="num">Total ARS</th>
                  <th>
                    <span className="evk-sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((p) => (
                  <tr key={p.id}>
                    <td>
                      <Link
                        className="evk-table-link"
                        href={reviewHref(p.buildingId, p.year, p.month, p.id)}
                      >
                        {p.building.name}
                      </Link>
                    </td>
                    <td>{coverageLabel(p).replaceAll(' de ', ' ')}</td>
                    <td>
                      <Badge tone={PERIOD_STATUS[p.status].tone} dot>
                        {PERIOD_STATUS[p.status].label}
                      </Badge>
                      {p.warningCount > 0 && (
                        <span className="evk-cell-note">
                          {p.warningCount} unidades con observaciones
                        </span>
                      )}
                    </td>
                    <td className="num">{p.lineCount}</td>
                    <td className="num evk-mono">
                      {p.lineCount ? `${fmtNum(Number(p.totalKwh), 3)} kWh` : '—'}
                    </td>
                    <td className="num evk-mono strong">
                      {p.lineCount ? fmtMoney(Number(p.totalImporte)) : '—'}
                    </td>
                    <td>
                      <div className="evk-actions">
                        <Link
                          className="evon-btn evon-btn--secondary evon-btn--sm"
                          href={reviewHref(p.buildingId, p.year, p.month, p.id)}
                        >
                          {p.status === 'pending_review' ? 'Revisar' : 'Ver detalle'}
                          <ArrowRight size={14} />
                        </Link>
                        {['approved', 'exported'].includes(p.status) && p.lineCount > 0 && (
                          <a
                            href={`/api/periods/${p.id}/csv`}
                            download
                            className="evon-btn evon-btn--ghost evon-btn--sm"
                            aria-label={`Descargar CSV de ${p.building.name}, ${monthLabel(p.year, p.month)}, ${coverageLabel(p)}`}
                          >
                            <Download size={15} />
                            CSV
                          </a>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
      </Card>
    </div>
  )
}
