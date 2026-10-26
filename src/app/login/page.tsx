import { Card } from '@/components/ds/Card'
import { getBuildingAdmin } from '@/infra/auth/session'
import { redirect } from 'next/navigation'
import { LoginForm } from './form'

export const dynamic = 'force-dynamic'

export default async function LoginPage() {
  if (await getBuildingAdmin()) redirect('/dashboard')
  return (
    <main className="evk-page" style={{ maxWidth: 440, margin: '10vh auto', padding: 24 }}>
      <h1 className="evk-h1">Ingresá a Evon</h1>
      <Card padded>
        <LoginForm />
      </Card>
    </main>
  )
}
