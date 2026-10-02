import { Card } from '@/components/ds/Card'
import { currentMonthKey } from '@/lib/panel'
import { monthKey } from '@/lib/panel'
import { listBuildings } from '@/server/catalog'
import { previousBillingMonth } from '@/server/orchestration/billing-cycle'
import Link from 'next/link'

export default async function NewPeriodPage({
  searchParams,
}: { searchParams: Promise<{ buildingId?: string }> }) {
  const [buildings, query] = await Promise.all([listBuildings(), searchParams])
  const previous = previousBillingMonth(new Date())
  return (
    <div className="evk-page">
      <div>
        <Link className="evk-back-link evk-eyebrow" href="/periods">
          ← Liquidaciones
        </Link>
        <h1 className="evk-h1">Preparar una liquidación</h1>
        <p className="evk-lead">Elegí el consorcio y el mes que querés llevar a las expensas.</p>
      </div>
      <Card padded className="evk-form-card">
        {buildings.length === 0 ? (
          <div className="evk-empty">
            <p>Primero necesitás un consorcio.</p>
            <Link href="/buildings/new" className="evon-btn evon-btn--primary evon-btn--md">
              Agregar consorcio
            </Link>
          </div>
        ) : (
          <form action="/periods/review" className="evk-form">
            <label>
              Consorcio
              <select
                name="buildingId"
                required
                defaultValue={query.buildingId ?? (buildings.length === 1 ? buildings[0].id : '')}
                className="evon-select"
              >
                <option value="" disabled>
                  Seleccioná un consorcio
                </option>
                {buildings.map((b) => (
                  <option value={b.id} key={b.id}>
                    {b.name}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Mes a liquidar
              <input
                type="month"
                name="month"
                required
                min="2000-01"
                max={currentMonthKey()}
                defaultValue={monthKey(previous.year, previous.month)}
                className="evon-input"
              />
            </label>
            <p className="evk-note">
              Para el mes en curso, solo se incluyen los días completos. Antes de calcular vas a
              poder ver las unidades del consorcio.
            </p>
            <div className="evk-actions">
              <button className="evon-btn evon-btn--primary evon-btn--md" type="submit">
                Continuar
              </button>
              <Link href="/periods" className="evon-btn evon-btn--ghost evon-btn--md">
                Cancelar
              </Link>
            </div>
          </form>
        )}
      </Card>
    </div>
  )
}
