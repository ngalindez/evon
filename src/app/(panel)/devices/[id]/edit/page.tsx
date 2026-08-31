import { DeviceForm } from '@/components/panel/DeviceForm'
import { getActiveBuilding, getMeterDevice, listUnitsForBuilding } from '@/server/catalog'
import { notFound } from 'next/navigation'
import { updateDeviceAction } from '../../actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Editar disyuntor · Evon' }

export default async function EditDevicePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const device = await getMeterDevice(id)
  if (!device) notFound()
  const buildingId = device.unit.buildingId
  const [units, activeBuilding] = await Promise.all([
    listUnitsForBuilding(buildingId),
    getActiveBuilding(),
  ])

  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">{activeBuilding?.name ?? 'Consorcio'} · Dispositivos</p>
          <h1 className="evk-h1">Editar dispositivo</h1>
          <p
            style={{
              margin: '6px 0 0',
              color: 'var(--text-secondary)',
              fontSize: 'var(--text-sm)',
            }}
          >
            {device.label ? `${device.label} · ` : ''}
            <span className="evk-mono">{device.providerDeviceId}</span>
          </p>
        </div>
      </div>
      <DeviceForm
        initial={{
          unitId: device.unitId,
          providerDeviceId: device.providerDeviceId,
          label: device.label,
        }}
        units={units}
        action={updateDeviceAction.bind(null, id)}
        submitLabel="Guardar cambios"
        cancelHref={`/devices/${id}`}
      />
    </div>
  )
}
