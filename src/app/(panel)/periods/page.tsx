import { PeriodsList } from '@/components/panel/PeriodsList'
import { listPeriodHistory } from '@/server/billing/history'
import { listBuildings } from '@/server/catalog'

export default async function PeriodsPage() {
  const [buildings, periods] = await Promise.all([listBuildings(), listPeriodHistory()])
  return (
    <PeriodsList
      buildings={buildings.map(({ id, name }) => ({ id, name }))}
      periods={periods.map((p) => ({
        id: p.id,
        buildingId: p.buildingId,
        building: { name: p.building.name },
        year: p.year,
        month: p.month,
        status: p.status,
        periodStart: p.periodStart,
        periodEnd: p.periodEnd,
        lineCount: p.lineCount,
        warningCount: p.warningCount,
        totalKwh: p.totalKwh.toString(),
        totalImporte: p.totalImporte.toString(),
      }))}
    />
  )
}
