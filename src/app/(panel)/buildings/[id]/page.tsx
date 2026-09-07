import { Badge } from '@/components/ds/Badge'
import { Button } from '@/components/ds/Button'
import { Card } from '@/components/ds/Card'
import { DeleteButton } from '@/components/panel/DeleteButton'
import { TableScroll } from '@/components/panel/TableScroll'
import { getBuilding, listUnitsForBuilding } from '@/server/catalog'
import { ArrowLeft, MapPin, Pencil, Plus, Users } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { deleteBuildingAction } from '../actions'
import { deleteUnitAction } from './units/actions'

export const dynamic = 'force-dynamic'

export default async function BuildingDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const [building, units] = await Promise.all([getBuilding(id), listUnitsForBuilding(id)])
  if (!building) notFound()

  const totalDevices = units.reduce((s, u) => s + u._count.meterDevices, 0)

  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">
            <Link href="/buildings" className="evk-back-link">
              <ArrowLeft size={12} strokeWidth={2.4} aria-hidden="true" />
              Consorcios
            </Link>
          </p>
          <h1 className="evk-h1">{building.name}</h1>
          {building.address && (
            <p
              style={{
                margin: '6px 0 0',
                color: 'var(--text-secondary)',
                fontSize: 'var(--text-sm)',
                display: 'inline-flex',
                alignItems: 'center',
                gap: 6,
              }}
            >
              <MapPin size={14} strokeWidth={1.9} />
              {building.address}
            </p>
          )}
        </div>
        <div style={{ display: 'flex', gap: 8 }}>
          <Link href={`/buildings/${id}/edit`}>
            <Button
              type="button"
              variant="secondary"
              iconLeft={<Pencil size={14} strokeWidth={1.9} />}
            >
              Editar datos
            </Button>
          </Link>
          <DeleteButton
            action={deleteBuildingAction.bind(null, id)}
            confirmText={`Eliminar "${building.name}"? Se borran sus unidades, disyuntores y períodos.`}
            label="Eliminar consorcio"
            size="md"
          />
        </div>
      </div>

      <div className="evk-stats">
        <Card padded>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span
              style={{
                font: 'var(--weight-semibold) var(--text-2xs)/1.2 var(--font-sans)',
                letterSpacing: 'var(--tracking-caps)',
                textTransform: 'uppercase',
                color: 'var(--text-tertiary)',
              }}
            >
              Distribuidora
            </span>
            <Badge tone="brand">{building.distribuidora}</Badge>
          </div>
        </Card>
        <Card padded>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span
              style={{
                font: 'var(--weight-semibold) var(--text-2xs)/1.2 var(--font-sans)',
                letterSpacing: 'var(--tracking-caps)',
                textTransform: 'uppercase',
                color: 'var(--text-tertiary)',
              }}
            >
              Unidades funcionales
            </span>
            <strong className="evk-mono" style={{ fontSize: 26 }}>
              {units.length}
            </strong>
          </div>
        </Card>
        <Card padded>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <span
              style={{
                font: 'var(--weight-semibold) var(--text-2xs)/1.2 var(--font-sans)',
                letterSpacing: 'var(--tracking-caps)',
                textTransform: 'uppercase',
                color: 'var(--text-tertiary)',
              }}
            >
              Disyuntores
            </span>
            <strong className="evk-mono" style={{ fontSize: 26 }}>
              {totalDevices}
            </strong>
          </div>
        </Card>
      </div>

      <Card
        title="Unidades funcionales"
        subtitle="Cada UF se cobra como una línea del CSV."
        action={
          <Link href={`/buildings/${id}/units/new`}>
            <Button type="button" size="sm" iconLeft={<Plus size={14} strokeWidth={1.9} />}>
              Agregar unidad
            </Button>
          </Link>
        }
      >
        {units.length === 0 ? (
          <div className="evk-empty" style={{ padding: '40px 20px' }}>
            <Users size={26} strokeWidth={1.9} />
            <p>Sin unidades cargadas todavía.</p>
            <span>Agregá una por cochera medida.</span>
          </div>
        ) : (
          <TableScroll label="Tabla de unidades">
            <table className="evk-table">
              <thead>
                <tr>
                  <th>Etiqueta</th>
                  <th>Propietario</th>
                  <th>Ref. en expensas</th>
                  <th className="num">Disyuntores</th>
                  <th />
                </tr>
              </thead>
              <tbody>
                {units.map((u) => (
                  <tr key={u.id}>
                    <td className="evk-table__uf">{u.label}</td>
                    <td>{u.ownerName ?? '—'}</td>
                    <td>
                      {u.externalRef ? (
                        <Badge tone="neutral">{u.externalRef}</Badge>
                      ) : (
                        <span className="evk-muted">—</span>
                      )}
                    </td>
                    <td className="num evk-mono">{u._count.meterDevices}</td>
                    <td
                      style={{
                        display: 'flex',
                        gap: 8,
                        justifyContent: 'flex-end',
                      }}
                    >
                      <Link href={`/buildings/${id}/units/${u.id}`}>
                        <Button
                          type="button"
                          variant="secondary"
                          size="sm"
                          iconLeft={<Pencil size={14} strokeWidth={1.9} />}
                        >
                          Editar
                        </Button>
                      </Link>
                      <DeleteButton
                        action={deleteUnitAction.bind(null, id, u.id)}
                        confirmText={`Eliminar la unidad "${u.label}"? Se borran sus disyuntores y lecturas.`}
                      />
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
