import { Card } from '@/components/ds/Card'
import { DeviceForm } from '@/components/panel/DeviceForm'
import { getBuilding, listBuildings, listUnitsForBuilding } from '@/server/catalog'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { createDeviceAction } from '../actions'

export default async function NewDevicePage({
  searchParams,
}: { searchParams: Promise<{ buildingId?: string; unitId?: string }> }) {
  const query = await searchParams
  const buildings = await listBuildings()
  const building = query.buildingId ? await getBuilding(query.buildingId) : null
  if (query.buildingId && !building) notFound()
  const units = building ? await listUnitsForBuilding(building.id) : []
  return (
    <div className="evk-page">
      <div>
        <Link
          className="evk-back-link evk-eyebrow"
          href={building ? `/buildings/${building.id}` : '/devices'}
        >
          ← {building?.name ?? 'Lecturas'}
        </Link>
        <h1 className="evk-h1">Agregar medidor</h1>
        <p className="evk-lead">
          Asigná el medidor a la unidad que recibe el cargo en las expensas.
        </p>
      </div>
      {!building ? (
        <Card padded className="evk-form-card">
          {buildings.length ? (
            <form className="evk-form" action="/devices/new">
              <label>
                Consorcio
                <select className="evon-select" name="buildingId" required defaultValue="">
                  <option disabled value="">
                    Seleccioná un consorcio
                  </option>
                  {buildings.map((b) => (
                    <option value={b.id} key={b.id}>
                      {b.name}
                    </option>
                  ))}
                </select>
              </label>
              <button type="submit" className="evon-btn evon-btn--primary evon-btn--md">
                Continuar
              </button>
            </form>
          ) : (
            <Link href="/buildings/new" className="evon-btn evon-btn--primary evon-btn--md">
              Agregar primer consorcio
            </Link>
          )}
        </Card>
      ) : units.length === 0 ? (
        <Card
          title="Primero agregá una unidad"
          subtitle="Cada medidor necesita una unidad a la que asignar el consumo."
        >
          <Link
            href={`/buildings/${building.id}/units/new`}
            className="evon-btn evon-btn--primary evon-btn--md"
          >
            Agregar unidad
          </Link>
        </Card>
      ) : (
        <DeviceForm
          units={units}
          initial={
            query.unitId && units.some((u) => u.id === query.unitId)
              ? { unitId: query.unitId, providerDeviceId: '', label: null }
              : undefined
          }
          action={createDeviceAction}
          submitLabel="Agregar medidor"
          cancelHref={`/buildings/${building.id}`}
        />
      )}
    </div>
  )
}
