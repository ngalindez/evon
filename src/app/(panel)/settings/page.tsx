import { Card } from '@/components/ds/Card'
import { prisma } from '@/infra/db/client'
import Link from 'next/link'

export default async function SettingsPage() {
  const admin = await prisma.buildingAdmin.findFirst({
    orderBy: { createdAt: 'asc' },
    include: { _count: { select: { buildings: true } } },
  })
  return (
    <div className="evk-page">
      <div>
        <p className="evk-eyebrow">Datos de administración</p>
        <h1 className="evk-h1">Cuenta</h1>
        <p className="evk-lead">Datos de contacto registrados para esta administración.</p>
      </div>
      <Card title="Administración" className="evk-form-card">
        {admin ? (
          <dl className="evk-account-details">
            <dt>Nombre</dt>
            <dd>{admin.name}</dd>
            <dt>Email de contacto</dt>
            <dd>{admin.email}</dd>
            <dt>Consorcios</dt>
            <dd>
              <Link href="/buildings" className="evk-text-link">
                {admin._count.buildings} consorcios →
              </Link>
            </dd>
          </dl>
        ) : (
          <p>No hay una administración registrada.</p>
        )}
      </Card>
    </div>
  )
}
