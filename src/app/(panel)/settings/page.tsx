import { Badge } from '@/components/ds/Badge'
import { Card } from '@/components/ds/Card'
import { ReseedButton } from '@/components/panel/ReseedButton'
import { prisma } from '@/infra/db/client'
import { Settings as SettingsIcon, User } from 'lucide-react'
import { reseedDemoAction } from './actions'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Configuración · Evon' }

export default async function SettingsPage() {
  const admin = await prisma.buildingAdmin.findFirst({ orderBy: { createdAt: 'asc' } })

  return (
    <div className="evk-page">
      <div className="evk-page__head">
        <div>
          <p className="evk-eyebrow">Configuración</p>
          <h1 className="evk-h1">Ajustes</h1>
        </div>
        <Badge tone="warning" dot>
          Auth pendiente
        </Badge>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 20 }}>
        <Card
          title="Cuenta"
          subtitle="Administrador con el que se hizo el seed"
          action={<User size={18} strokeWidth={1.9} />}
        >
          {admin ? (
            <dl
              style={{
                display: 'grid',
                gridTemplateColumns: 'auto 1fr',
                gap: '8px 16px',
                margin: 0,
              }}
            >
              <dt className="evk-eyebrow" style={{ margin: 0 }}>
                Nombre
              </dt>
              <dd style={{ margin: 0 }}>{admin.name}</dd>
              <dt className="evk-eyebrow" style={{ margin: 0 }}>
                Email
              </dt>
              <dd className="evk-mono" style={{ margin: 0 }}>
                {admin.email}
              </dd>
              <dt className="evk-eyebrow" style={{ margin: 0 }}>
                Auth
              </dt>
              <dd style={{ margin: 0 }}>
                <Badge tone="warning">Pendiente</Badge>
              </dd>
            </dl>
          ) : (
            <p style={{ margin: 0, color: 'var(--text-secondary)' }}>
              Sin administradores cargados. Re-cargá los datos demo abajo.
            </p>
          )}
        </Card>

        <Card
          title="Datos del piloto"
          subtitle="Restaura el estado inicial del demo"
          action={<SettingsIcon size={18} strokeWidth={1.9} />}
        >
          <p
            style={{
              margin: '0 0 16px',
              color: 'var(--text-secondary)',
              fontSize: 'var(--text-sm)',
            }}
          >
            Borra todos los consorcios, unidades, disyuntores, lecturas, períodos y tarifas, y
            vuelve a cargar los datos de Torres del Río (8 unidades, 7 lecturas).
          </p>
          <ReseedButton action={reseedDemoAction} />
        </Card>
      </div>
    </div>
  )
}
