import { BuildingForm } from '@/components/panel/BuildingForm'
import { DeleteButton } from '@/components/panel/DeleteButton'
import { getBuilding } from '@/server/catalog'
import { notFound } from 'next/navigation'
import { deleteBuildingAction } from '../../actions'
import { updateBuildingAction } from '../../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Editar consorcio · Evon' }

export default async function EditBuildingPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const building = await getBuilding(id)
  if (!building) notFound()

  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">Cartera · Editar</p>
          <h1 className="evk-h1">{building.name}</h1>
        </div>
      </div>
      <BuildingForm
        initial={building}
        action={updateBuildingAction.bind(null, id)}
        submitLabel="Guardar cambios"
      />
      <details className="evk-secondary-actions">
        <summary>Eliminar</summary>
        <p className="evk-note">Esta acción no se puede deshacer.</p>
        <DeleteButton
          action={deleteBuildingAction.bind(null, id)}
          confirmText={`Eliminar ${building.name}? Se borran sus unidades, medidores, lecturas y liquidaciones.`}
          label="Eliminar consorcio"
        />
      </details>
    </div>
  )
}
