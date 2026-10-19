import { BuildingsList } from '@/components/panel/BuildingsList'
import { listBuildingsWithCounts } from '@/server/catalog'

export default async function BuildingsPage() {
  const buildings = await listBuildingsWithCounts()
  return (
    <BuildingsList
      all={buildings.map(({ id, name, address, distribuidora, unitCount, deviceCount }) => ({
        id,
        name,
        address,
        distribuidora,
        unitCount,
        deviceCount,
      }))}
    />
  )
}
