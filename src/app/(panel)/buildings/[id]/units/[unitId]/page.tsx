import { DeleteButton } from '@/components/panel/DeleteButton'
import { UnitForm } from '@/components/panel/UnitForm'
import { getBuilding, getUnit } from '@/server/catalog'
import { notFound } from 'next/navigation'
import { deleteUnitAction } from '../actions'
import { updateUnitAction } from '../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Editar unidad · Evon' }

export default async function EditUnitPage({
  params,
}: {
  params: Promise<{ id: string; unitId: string }>
}) {
  const { id, unitId } = await params
  const [building, unit] = await Promise.all([getBuilding(id), getUnit(unitId)])
  if (!building || !unit) notFound()
  if (unit.buildingId !== id) notFound()

  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">{building.name} · Unidades</p>
          <h1 className="evk-h1">Editar {unit.label}</h1>
        </div>
      </div>
      <UnitForm
        initial={{ label: unit.label, ownerName: unit.ownerName, externalRef: unit.externalRef }}
        action={updateUnitAction.bind(null, id, unitId)}
        submitLabel="Guardar cambios"
        buildingId={id}
      />
      <details className="evk-secondary-actions">
        <summary>Eliminar</summary>
        <p className="evk-note">Esta acción no se puede deshacer.</p>
        <DeleteButton
          action={deleteUnitAction.bind(null, id, unitId)}
          confirmText={`Eliminar ${unit.label}? Se borran sus medidores, lecturas y cargos asociados.`}
          label="Eliminar unidad"
        />
      </details>
    </div>
  )
}
