import { Badge } from '@/components/ds/Badge'
import { Card } from '@/components/ds/Card'
import { TableScroll } from '@/components/panel/TableScroll'
import { fmtNum } from '@/lib/format'
import { listTariffs } from '@/server/tariffs'
import { Plus } from 'lucide-react'
import Link from 'next/link'

export default async function TariffsPage() {
  const tariffs = await listTariffs()
  const now = new Date()
  const current = new Map<string, string>()
  for (const tariff of tariffs)
    if (tariff.effectiveFrom <= now && !current.has(tariff.distribuidora))
      current.set(tariff.distribuidora, tariff.id)
  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">Precio de la energía</p>
          <h1 className="evk-h1">Tarifas</h1>
          <p className="evk-lead">
            Un precio por distribuidora, aplicado a todos sus consorcios desde la fecha indicada.
          </p>
        </div>
        <Link href="/tariffs/new" className="evon-btn evon-btn--primary evon-btn--md">
          <Plus size={17} />
          Agregar tarifa
        </Link>
      </div>
      <Card
        title="Precios por kWh"
        subtitle="Cada día se calcula con la tarifa vigente en esa fecha. Para un cambio de precio, agregá una nueva tarifa con su fecha de inicio."
      >
        {tariffs.length === 0 ? (
          <div className="evk-empty">
            <p>Todavía no hay tarifas.</p>
            <span>Agregá el precio de la distribuidora para poder calcular los cargos.</span>
            <Link href="/tariffs/new" className="evon-btn evon-btn--primary evon-btn--md">
              Agregar primera tarifa
            </Link>
          </div>
        ) : (
          <TableScroll label="Tarifas de energía">
            <table className="evk-table">
              <thead>
                <tr>
                  <th>Distribuidora</th>
                  <th className="num">Precio ARS / kWh</th>
                  <th>Vigente desde</th>
                  <th>Vigencia</th>
                  <th>
                    <span className="evk-sr-only">Acción</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {tariffs.map((t) => (
                  <tr key={t.id}>
                    <td className="evk-table__uf">{t.distribuidora}</td>
                    <td className="num evk-mono strong">$ {fmtNum(Number(t.pricePerKwh), 6)}</td>
                    <td>{t.effectiveFrom.toLocaleDateString('es-AR', { timeZone: 'UTC' })}</td>
                    <td>
                      <Badge tone={current.get(t.distribuidora) === t.id ? 'success' : 'neutral'}>
                        {current.get(t.distribuidora) === t.id
                          ? 'Vigente hoy'
                          : t.effectiveFrom > now
                            ? 'Programada'
                            : 'Anterior'}
                      </Badge>
                    </td>
                    <td>
                      <Link
                        href={`/tariffs/${t.id}`}
                        className="evon-btn evon-btn--secondary evon-btn--sm"
                      >
                        Editar tarifa
                      </Link>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </TableScroll>
        )}
      </Card>
      <p className="evk-note">
        Los importes ya calculados conservan la tarifa usada en esa liquidación.
      </p>
    </div>
  )
}
