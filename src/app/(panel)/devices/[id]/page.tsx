import { Card } from '@/components/ds/Card'
import { StatusDot } from '@/components/ds/StatusDot'
import { ConnectionCheck } from '@/components/panel/ConnectionCheck'
import { ReadNowButton } from '@/components/panel/ReadNowButton'
import { UsageGraph } from '@/components/panel/UsageGraph'
import { fmtNum, formatRelative } from '@/lib/format'
import { currentConnectionCheck, deriveStatus, getBuilding, getMeterDevice } from '@/server/catalog'
import { getLatestSample, getUsageSeries } from '@/server/metering'
import { ArrowLeft, Cpu } from 'lucide-react'
import Link from 'next/link'
import { notFound } from 'next/navigation'
import { triggerReadAction } from '../actions'

export const dynamic = 'force-dynamic'

export default async function DeviceDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const device = await getMeterDevice(id)
  if (!device) notFound()

  const [latest, day, week, month] = await Promise.all([
    getLatestSample(id),
    getUsageSeries(id, 'day'),
    getUsageSeries(id, 'week'),
    getUsageSeries(id, 'month'),
  ])

  const now = new Date()
  const status = deriveStatus(latest?.readAt ?? null, now)
  const building = await getBuilding(device.unit.buildingId)
  const heading = device.label ?? `Medidor de ${device.unit.label}`

  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">
            <Link href={`/devices?buildingId=${device.unit.buildingId}`} className="evk-back-link">
              <ArrowLeft size={12} strokeWidth={2.4} aria-hidden="true" />
              {building?.name} · Lecturas
            </Link>
          </p>
          <h1 className="evk-h1">{heading}</h1>
          <p
            style={{
              margin: '6px 0 0',
              color: 'var(--text-secondary)',
              fontSize: 'var(--text-sm)',
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <Cpu size={14} strokeWidth={1.9} />
            <span className="evk-mono">{device.providerDeviceId}</span>
          </p>
        </div>
        <ReadNowButton action={triggerReadAction.bind(null, id)}>
          <Link className="evon-btn evon-btn--secondary evon-btn--md" href={`/devices/${id}/edit`}>
            Editar medidor
          </Link>
        </ReadNowButton>
      </div>

      {!latest && (
        <div
          style={{
            background: 'var(--warning-soft)',
            color: 'var(--warning-text)',
            padding: '10px 14px',
            borderRadius: 'var(--radius-md)',
            fontSize: 'var(--text-sm)',
          }}
        >
          Todavía no hay lecturas de este medidor. Usá "Leer ahora" para tomar la primera (si falla,
          verificá su ID y conexión).
        </div>
      )}

      <div className="evk-stats evk-stats--three">
        <Card padded>
          <div className="evon-stat">
            <div className="evon-stat__label">Unidad funcional</div>
            <div className="evon-stat__value">{device.unit.label}</div>
          </div>
        </Card>
        <Card padded>
          <div className="evon-stat">
            <div className="evon-stat__label">Lecturas</div>
            <div className="evon-stat__value">
              <StatusDot status={status} label={!latest ? 'Sin lecturas' : undefined} />
            </div>
            <div className="evon-stat__foot">Última consulta de conexión</div>
            <ConnectionCheck check={currentConnectionCheck(device)} />
          </div>
        </Card>
        <Card padded>
          <div className="evon-stat">
            <div className="evon-stat__label">Contador acumulado</div>
            <div className="evon-stat__value evon-stat__value--mono">
              {latest ? fmtNum(Number(latest.counterKwh), 2) : '—'}
              {latest && <span className="unit">kWh</span>}
            </div>
            <div className="evon-stat__foot">
              <span>{formatRelative(latest?.readAt ?? null, now, 'sin lecturas')}</span>
            </div>
          </div>
        </Card>
      </div>

      <Card title="Consumo" subtitle="Diferencia de lecturas acumuladas por período.">
        <UsageGraph series={{ day, week, month }} />
      </Card>
    </div>
  )
}
