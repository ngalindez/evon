'use client'

import { Button } from '@/components/ds/Button'
import Link from 'next/link'

export default function PanelError({ reset }: { reset: () => void }) {
  return (
    <div className="evk-page" role="alert">
      <h1 className="evk-h1">No pudimos cargar esta pantalla.</h1>
      <p className="evk-lead">Intentá nuevamente para consultar los datos de tu administración.</p>
      <div className="evk-actions">
        <Button onClick={reset}>Reintentar</Button>
        <Link href="/dashboard" className="evon-btn evon-btn--secondary evon-btn--md">
          Volver al inicio
        </Link>
      </div>
    </div>
  )
}
