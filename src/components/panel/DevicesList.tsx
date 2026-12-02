'use client'

import { Card } from '@/components/ds/Card'
import { StatusDot } from '@/components/ds/StatusDot'
import { ConnectionCheck } from '@/components/panel/ConnectionCheck'
import { FilterForm } from '@/components/panel/FilterForm'
import { TableScroll } from '@/components/panel/TableScroll'
import { fmtNum, formatRelative } from '@/lib/format'
import type { DeviceRow } from '@/server/catalog'
import { Plus } from 'lucide-react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'

export function DevicesList({
  buildings,
  devices,
  now,
}: {
  buildings: { id: string; name: string }[]
  devices: DeviceRow[]
  now: Date
}) {
  const query = Object.fromEntries(useSearchParams())
  const q = (query.q ?? '').trim().toLocaleLowerCase('es-AR')
  const rows = devices.filter(
    (d) =>
      (!query.buildingId || d.buildingId === query.buildingId) &&
      (query.attention !== '1' || d.status !== 'online') &&
      `${d.uf} ${d.label ?? ''} ${d.providerDeviceId} ${d.buildingName}`
        .toLocaleLowerCase('es-AR')
        .includes(q),
  )
  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">Seguimiento de medidores</p>
          <h1 className="evk-h1">Lecturas</h1>
          <p className="evk-lead">
            Comprobá si cada medidor está enviando datos. Abrí uno para ver su consumo.
          </p>
        </div>
        <Link
          href={`/devices/new${query.buildingId ? `?buildingId=${encodeURIComponent(query.buildingId)}` : ''}`}
          className="evon-btn evon-btn--primary evon-btn--md"
        >
          <Plus size={17} />
          Agregar medidor
        </Link>
      </div>
      <FilterForm action="/devices">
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
          Buscar
          <input
            className="evon-input"
            name="q"
            defaultValue={query.q ?? ''}
            placeholder="Unidad, nombre o ID del medidor"
          />
        </label>
        <label className="evk-check">
          <input
            name="attention"
            value="1"
            type="checkbox"
            defaultChecked={query.attention === '1'}
          />
          Sin lectura reciente
        </label>
      </FilterForm>
      <Card
        title={`${rows.length} ${rows.length === 1 ? 'medidor' : 'medidores'}`}
        subtitle="La conexión se comprueba al tomar cada lectura diaria o manual."
      >
        {rows.length === 0 ? (
          <div className="evk-empty">
            <p>No hay medidores para esta selección.</p>
            <span>Probá otros filtros o agregá el primer medidor de una unidad.</span>
            <Link
              href={`/devices/new${query.buildingId ? `?buildingId=${encodeURIComponent(query.buildingId)}` : ''}`}
              className="evon-btn evon-btn--secondary evon-btn--md"
            >
              Agregar medidor
            </Link>
          </div>
        ) : (
          <TableScroll label="Lecturas de medidores">
            <table className="evk-table">
              <thead>
                <tr>
                  <th>Consorcio / unidad</th>
                  <th>Medidor</th>
                  <th>Lecturas</th>
                  <th>Última consulta de conexión</th>
                  <th>Última lectura</th>
                  <th className="num">Contador acumulado</th>
                  <th>
                    <span className="evk-sr-only">Acción</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {rows.map((d) => (
                  <tr key={d.id}>
                    <td>
                      <Link href={`/buildings/${d.buildingId}`} className="evk-table-link">
                        {d.buildingName}
                      </Link>
                      <span className="evk-cell-note">{d.uf}</span>
                    </td>
                    <td>
                      <Link href={`/devices/${d.id}`} className="evk-table-link">
                        {d.label ?? d.uf}
                      </Link>
                    </td>
                    <td>
                      <StatusDot
                        status={d.status}
                        label={!d.lastReadAt ? 'Sin lecturas' : undefined}
                      />
                    </td>
                    <td>
                      <ConnectionCheck check={d.connectionCheck} />
                    </td>
                    <td>{formatRelative(d.lastReadAt, now, 'Todavía sin datos')}</td>
                    <td className="num evk-mono">
                      {d.lastCounterKwh == null
                        ? '—'
                        : `${fmtNum(Number(d.lastCounterKwh), 2)} kWh`}
                    </td>
                    <td>
                      <Link
                        href={`/devices/${d.id}`}
                        className="evon-btn evon-btn--secondary evon-btn--sm"
                      >
                        Ver consumo
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
      </Card>
      <p className="evk-note">
        El contador acumulado es la lectura total del medidor. El consumo y el importe de cada mes
        se consultan en{' '}
        <Link href="/periods" className="evk-text-link">
          Liquidaciones
        </Link>
        .
      </p>
    </div>
  )
}
