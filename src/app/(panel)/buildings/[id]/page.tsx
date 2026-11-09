import { Badge } from '@/components/ds/Badge'
import { Card } from '@/components/ds/Card'
import { TableScroll } from '@/components/panel/TableScroll'
import { argentinaClock } from '@/lib/billing-period'
import { fmtNum } from '@/lib/format'
import { getBuilding, listUnitsForBuilding } from '@/server/catalog'
import { BILLING_CLASSIFICATION, findBillingTariff, normalizeDistribuidora } from '@/server/tariffs'
import { ArrowRight, Plus } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'

export default async function BuildingDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const now = argentinaClock(new Date())
  const [building, units] = await Promise.all([getBuilding(id), listUnitsForBuilding(id)])
  if (!building) notFound()
  const tariff = await findBillingTariff(
    building.distribuidora,
    now.getUTCFullYear(),
    now.getUTCMonth() + 1,
  )
  const deviceCount = units.reduce((sum, unit) => sum + unit._count.meterDevices, 0)
  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <Link className="evk-back-link evk-eyebrow" href="/buildings">
            ← Consorcios
          </Link>
          <h1 className="evk-h1">{building.name}</h1>
          <p className="evk-lead">
            {building.address ?? 'Sin dirección informada'} · {building.distribuidora}
          </p>
        </div>
        <Link href={`/buildings/${id}/edit`} className="evon-btn evon-btn--secondary evon-btn--md">
          Editar consorcio
        </Link>
      </div>
      <div className="evk-shortcuts">
        <Link href={`/periods/review?buildingId=${id}`}>
          <strong>
            Liquidaciones
            <ArrowRight size={18} />
          </strong>
          <span>Revisá los cargos y descargá los CSV.</span>
        </Link>
        <Link href={`/devices?buildingId=${id}`}>
          <strong>
            Lecturas
            <ArrowRight size={18} />
          </strong>
          <span>{deviceCount} medidores asignados a este consorcio.</span>
        </Link>
        <Link href="/tariffs">
          <strong>
            Tarifa {normalizeDistribuidora(building.distribuidora)} {BILLING_CLASSIFICATION}
            <ArrowRight size={18} />
          </strong>
          <span>
            {tariff
              ? `$ ${fmtNum(Number(tariff.pricePerKwh), 6)} / kWh vigente hoy`
              : 'La tarifa de este mes aún no está disponible.'}
          </span>
        </Link>
      </div>
      <Card
        title="Unidades funcionales"
        subtitle="Cada unidad recibe un cargo en las expensas. Asignale los medidores de sus cocheras."
        action={
          <Link
            className="evon-btn evon-btn--primary evon-btn--sm"
            href={`/buildings/${id}/units/new`}
          >
            <Plus size={15} />
            Agregar unidad
          </Link>
        }
      >
        {units.length === 0 ? (
          <div className="evk-empty">
            <p>Agregá la primera unidad.</p>
            <span>Después vas a poder vincular su medidor y registrar el consumo.</span>
            <Link
              className="evon-btn evon-btn--primary evon-btn--md"
              href={`/buildings/${id}/units/new`}
            >
              Agregar unidad
            </Link>
          </div>
        ) : (
          <TableScroll label="Unidades y medidores">
            <table className="evk-table">
              <thead>
                <tr>
                  <th>Unidad</th>
                  <th>Propietario</th>
                  <th>Referencia en expensas</th>
                  <th>Medidores</th>
                  <th>
                    <span className="evk-sr-only">Acciones</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {units.map((u) => (
                  <tr key={u.id}>
                    <td className="evk-table__uf">{u.label}</td>
                    <td>{u.ownerName ?? 'Sin informar'}</td>
                    <td>{u.externalRef ?? u.label}</td>
                    <td>
                      {u.meterDevices.length ? (
                        u.meterDevices.map((d) => (
                          <Link
                            key={d.id}
                            className="evk-cell-note evk-text-link"
                            href={`/devices/${d.id}`}
                          >
                            {d.label ?? d.providerDeviceId} →
                          </Link>
                        ))
                      ) : (
                        <Badge tone="warning">Sin medidor</Badge>
                      )}
                    </td>
                    <td>
                      <div className="evk-actions">
                        <Link
                          href={`/devices/new?buildingId=${id}&unitId=${u.id}`}
                          className="evon-btn evon-btn--secondary evon-btn--sm"
                        >
                          Agregar medidor
                        </Link>
                        <Link href={`/buildings/${id}/units/${u.id}`} className="evk-text-link">
                          Editar unidad
                        </Link>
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
