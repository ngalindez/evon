import { Badge } from '@/components/ds/Badge'
import { Card } from '@/components/ds/Card'
import { listBuildingsWithCounts } from '@/server/catalog'
import { ArrowRight, Building2, Plus } from 'lucide-react'
import Link from 'next/link'

export default async function BuildingsPage({
  searchParams,
}: { searchParams: Promise<{ q?: string }> }) {
  const query = await searchParams
  const all = await listBuildingsWithCounts()
  const search = (query.q ?? '').trim().toLocaleLowerCase('es-AR')
  const buildings = all.filter((b) =>
    `${b.name} ${b.address ?? ''}`.toLocaleLowerCase('es-AR').includes(search),
  )
  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">Tu cartera</p>
          <h1 className="evk-h1">Consorcios</h1>
          <p className="evk-lead">Unidades, medidores y liquidaciones de cada edificio.</p>
        </div>
        <Link href="/buildings/new" className="evon-btn evon-btn--primary evon-btn--md">
          <Plus size={17} />
          Agregar consorcio
        </Link>
      </div>
      <form action="/buildings" className="evk-filters">
        <label>
          Buscar consorcio
          <input
            className="evon-input"
            type="search"
            name="q"
            defaultValue={query.q ?? ''}
            placeholder="Nombre o dirección"
          />
        </label>
        <button className="evon-btn evon-btn--secondary evon-btn--md" type="submit">
          Buscar
        </button>
        {query.q && (
          <Link href="/buildings" className="evk-text-link">
            Limpiar
          </Link>
        )}
      </form>
      {buildings.length === 0 ? (
        <div className="evk-empty">
          <Building2 size={28} />
          <p>{all.length ? 'No encontramos ese consorcio.' : 'Tu primer consorcio empieza acá.'}</p>
          <span>
            {all.length
              ? 'Probá con otro nombre o dirección.'
              : 'Agregalo para configurar las unidades y empezar a medir el consumo.'}
          </span>
          <Link
            href={all.length ? '/buildings' : '/buildings/new'}
            className="evon-btn evon-btn--primary evon-btn--md"
          >
            {all.length ? 'Ver todos' : 'Agregar consorcio'}
          </Link>
        </div>
      ) : (
        <div className="evk-building-grid">
          {buildings.map((b) => (
            <Card
              key={b.id}
              title={
                <Link href={`/buildings/${b.id}`} className="evk-table-link">
                  {b.name}
                </Link>
              }
              subtitle={b.address ?? 'Sin dirección informada'}
              action={<Badge tone="brand">{b.distribuidora}</Badge>}
              footer={
                <>
                  <Link
                    href={`/buildings/${b.id}`}
                    className="evon-btn evon-btn--secondary evon-btn--sm"
                  >
                    Ver consorcio
                    <ArrowRight size={15} />
                  </Link>
                  <Link href={`/periods?buildingId=${b.id}`} className="evk-text-link">
                    Liquidaciones
                  </Link>
                </>
              }
            >
              <div className="evk-building-counts">
                <div>
                  <strong>{b.unitCount}</strong>
                  <span>Unidades</span>
                </div>
                <div>
                  <strong>{b.deviceCount}</strong>
                  <span>Medidores</span>
                </div>
              </div>
              {(!b.unitCount || !b.deviceCount) && (
                <p className="evk-note">
                  {!b.unitCount
                    ? 'Siguiente paso: agregar las unidades que reciben los cargos.'
                    : 'Siguiente paso: vincular los medidores a sus unidades.'}
                </p>
              )}
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
