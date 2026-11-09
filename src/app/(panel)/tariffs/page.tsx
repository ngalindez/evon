import { Badge } from '@/components/ds/Badge'
import { Card } from '@/components/ds/Card'
import { TableScroll } from '@/components/panel/TableScroll'
import { requireBuildingAdmin } from '@/infra/auth/session'
import { argentinaDateKey } from '@/lib/billing-period'
import { fmtMoney } from '@/lib/format'
import { currentMonthKey } from '@/lib/panel'
import { listTariffs } from '@/server/tariffs'

export default async function TariffsPage() {
  await requireBuildingAdmin()
  const tariffs = await listTariffs()
  const currentMonth = currentMonthKey()
  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">Precio de la energía</p>
          <h1 className="evk-h1">Tarifas</h1>
          <p className="evk-lead">
            Tarifas publicadas por ENRE, consultadas diariamente. Cada consorcio paga la G1 de su
            distribuidora, del mes de consumo.
          </p>
        </div>
      </div>
      <Card
        title="Cargos variables por kWh"
        subtitle="G1, G2 y G3 de EDENOR y EDESUR. No se incluyen cargos fijos."
      >
        {tariffs.length === 0 ? (
          <div className="evk-empty">
            <p>Todavía no hay tarifas publicadas disponibles.</p>
            <span>Los cálculos esperan la tarifa del mes correspondiente.</span>
          </div>
        ) : (
          <TableScroll label="Tarifas de energía">
            <table className="evk-table">
              <thead>
                <tr>
                  <th>Mes</th>
                  <th>Distribuidora</th>
                  <th>Clasificación</th>
                  <th className="num">Precio ARS / kWh</th>
                  <th>Vigencia</th>
                  <th>Fuente</th>
                </tr>
              </thead>
              <tbody>
                {tariffs.map((tariff) => {
                  const month = argentinaDateKey(tariff.effectiveFrom).slice(0, 7)
                  return (
                    <tr key={tariff.id}>
                      <td>{month}</td>
                      <td className="evk-table__uf">{tariff.distribuidora}</td>
                      <td>{tariff.classification}</td>
                      <td className="num evk-mono strong">
                        {fmtMoney(Number(tariff.pricePerKwh))}
                      </td>
                      <td>
                        <Badge tone={month === currentMonth ? 'success' : 'neutral'}>
                          {month === currentMonth ? 'Mes actual' : 'Anterior'}
                        </Badge>
                      </td>
                      <td>
                        <a
                          href={tariff.sourceUrl}
                          target="_blank"
                          rel="noreferrer"
                          className="evk-text-link"
                        >
                          ENRE
                        </a>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </TableScroll>
        )}
      </Card>
      <p className="evk-note">
        Las tarifas importadas y los importes ya calculados no se modifican.
      </p>
    </div>
  )
}
