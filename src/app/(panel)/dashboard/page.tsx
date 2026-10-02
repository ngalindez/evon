import { Badge } from '@/components/ds/Badge'
import { Card } from '@/components/ds/Card'
import { Stat } from '@/components/ds/Stat'
import { TableScroll } from '@/components/panel/TableScroll'
import { isFullBillingPeriod } from '@/lib/billing-period'
import { PERIOD_STATUS, monthLabel, reviewHref } from '@/lib/panel'
import { listPeriodHistory } from '@/server/billing/history'
import { getPortfolio } from '@/server/billing/portfolio'
import { previousBillingMonth } from '@/server/orchestration/billing-cycle'
import { ArrowRight, Building2, Plus } from 'lucide-react'
import Link from 'next/link'

export default async function DashboardPage() {
  const month = previousBillingMonth(new Date())
  const [buildings, pending, failed] = await Promise.all([
    getPortfolio(month.year, month.month),
    listPeriodHistory({ status: 'pending_review' }),
    listPeriodHistory({ status: 'failed' }),
  ])
  const overdue = buildings.reduce((sum, building) => sum + building.overdueCount, 0)
  const missing = buildings.filter(
    (building) => !building.hasTariff || !building.unitCount || !building.deviceCount,
  )
  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">Tu administración</p>
          <h1 className="evk-h1">
            Todo lo que necesita
            <br />
            tu atención.
          </h1>
          <p className="evk-lead">
            Revisá los cargos de cada consorcio y llevá los importes a las expensas.
          </p>
        </div>
        <Link href="/periods/new" className="evon-btn evon-btn--primary evon-btn--md">
          <Plus size={17} />
          Nueva liquidación
        </Link>
      </div>
      {buildings.length === 0 ? (
        <Card
          title="Empezá con tu primer consorcio"
          subtitle="Después agregá las unidades que reciben el cargo y sus medidores."
        >
          <ol className="evk-guide">
            <li>
              <strong>Cargá el consorcio</strong>
              <span>Nombre, dirección y distribuidora.</span>
            </li>
            <li>
              <strong>Agregá unidades y medidores</strong>
              <span>Vinculá cada consumo con la unidad que lo paga.</span>
            </li>
            <li>
              <strong>Definí la tarifa</strong>
              <span>Evon calcula los importes para tus expensas.</span>
            </li>
          </ol>
          <Link href="/buildings/new" className="evon-btn evon-btn--primary evon-btn--md">
            <Building2 size={17} />
            Agregar primer consorcio
          </Link>
        </Card>
      ) : (
        <>
          <div className="evk-stats evk-stats--three">
            <Link href="/periods?status=pending_review" className="evk-stat-link">
              <Card padded>
                <Stat
                  label="Liquidaciones para revisar"
                  value={pending.length}
                  footnote="Ver pendientes de todos los meses →"
                />
              </Card>
            </Link>
            <Link href="/devices?attention=1" className="evk-stat-link">
              <Card padded>
                <Stat
                  label="Medidores sin lectura reciente"
                  value={overdue}
                  footnote="Sin lectura en las últimas 24 h →"
                />
              </Card>
            </Link>
            <Link href="/buildings" className="evk-stat-link">
              <Card padded>
                <Stat
                  label="Consorcios administrados"
                  value={buildings.length}
                  footnote={
                    missing.length
                      ? `${missing.length} con configuración pendiente →`
                      : 'Ver unidades y medidores →'
                  }
                />
              </Card>
            </Link>
          </div>
          {pending.length > 0 && (
            <Card
              title="Listas para tu revisión"
              subtitle="Revisá las unidades y aprobá los cargos antes de pasarlos a las expensas."
              action={
                <Link href="/periods?status=pending_review" className="evk-text-link">
                  Ver todas
                </Link>
              }
            >
              <ul className="evk-task-list">
                {pending.slice(0, 4).map((period) => (
                  <li key={period.id}>
                    <div>
                      <strong>{period.building.name}</strong>
                      <span>
                        {monthLabel(period.year, period.month)}
                        {period.warningCount > 0
                          ? ` · ${period.warningCount} unidades con lecturas incompletas`
                          : ''}
                      </span>
                    </div>
                    <Link
                      className="evon-btn evon-btn--secondary evon-btn--sm"
                      href={reviewHref(period.buildingId, period.year, period.month, period.id)}
                    >
                      Revisar
                      <ArrowRight size={15} />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          {failed.length > 0 && (
            <Card
              title="Liquidaciones que no se pudieron calcular"
              subtitle="Abrí el detalle para revisar el problema y volver a intentar."
            >
              <ul className="evk-task-list">
                {failed.map((period) => (
                  <li key={period.id}>
                    <div>
                      <strong>{period.building.name}</strong>
                      <span>{monthLabel(period.year, period.month)}</span>
                    </div>
                    <Link
                      href={reviewHref(period.buildingId, period.year, period.month, period.id)}
                      className="evon-btn evon-btn--secondary evon-btn--sm"
                    >
                      Revisar problema
                      <ArrowRight size={15} />
                    </Link>
                  </li>
                ))}
              </ul>
            </Card>
          )}
          <Card
            title={`Expensas de ${monthLabel(month.year, month.month)}`}
            subtitle="Último mes completo. Cada consorcio tiene su propia liquidación."
            action={
              <Link href="/periods" className="evk-text-link">
                Ver todos los meses →
              </Link>
            }
          >
            <TableScroll label="Estado mensual de los consorcios">
              <table className="evk-table">
                <thead>
                  <tr>
                    <th>Consorcio</th>
                    <th>Liquidación</th>
                    <th>Lecturas actuales</th>
                    <th>
                      <span className="evk-sr-only">Acciones</span>
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {buildings.map((building) => (
                    <tr key={building.id}>
                      <td>
                        <Link className="evk-table-link" href={`/buildings/${building.id}`}>
                          {building.name}
                        </Link>
                        <span className="evk-cell-note">
                          {building.unitCount} {building.unitCount === 1 ? 'unidad' : 'unidades'} ·{' '}
                          {building.deviceCount}{' '}
                          {building.deviceCount === 1 ? 'medidor' : 'medidores'}
                        </span>
                      </td>
                      <td>
                        {building.period ? (
                          <>
                            <Badge tone={PERIOD_STATUS[building.period.status].tone} dot>
                              {PERIOD_STATUS[building.period.status].label}
                            </Badge>
                            {!isFullBillingPeriod(building.period) && (
                              <span className="evk-cell-note">Cálculo parcial del mes</span>
                            )}
                          </>
                        ) : (
                          <Badge tone="neutral">Sin liquidación</Badge>
                        )}
                        {!building.hasTariff && (
                          <Link href="/tariffs/new" className="evk-cell-note evk-text-link">
                            Agregar tarifa {building.distribuidora}
                          </Link>
                        )}
                      </td>
                      <td>
                        <Link
                          href={`/devices?buildingId=${building.id}${building.overdueCount ? '&attention=1' : ''}`}
                          className="evk-text-link"
                        >
                          {building.deviceCount === 0
                            ? 'Agregar medidores'
                            : building.overdueCount
                              ? `${building.overdueCount} sin lectura reciente`
                              : 'Lecturas al día'}
                        </Link>
                      </td>
                      <td className="num">
                        <Link
                          className="evon-btn evon-btn--secondary evon-btn--sm"
                          href={
                            building.unitCount && building.deviceCount
                              ? reviewHref(
                                  building.id,
                                  month.year,
                                  month.month,
                                  building.period?.id,
                                )
                              : `/buildings/${building.id}`
                          }
                        >
                          {building.unitCount && building.deviceCount
                            ? building.period
                              ? 'Ver liquidación'
                              : 'Preparar liquidación'
                            : 'Completar configuración'}
                          <ArrowRight size={15} />
                        </Link>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </TableScroll>
          </Card>
        </>
      )}
    </div>
  )
}
