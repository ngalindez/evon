import { DevicesList } from '@/components/panel/DevicesList'
import { listBuildings, listDeviceRows } from '@/server/catalog'

export default async function DevicesPage() {
  const now = new Date()
  const [buildings, devices] = await Promise.all([listBuildings(), listDeviceRows(undefined, now)])
  return (
    <DevicesList
      buildings={buildings.map(({ id, name }) => ({ id, name }))}
      devices={devices}
      now={now}
    />
  )
}
