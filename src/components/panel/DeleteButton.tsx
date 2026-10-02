'use client'

import { Alert } from '@/components/ds/Alert'
import { Button } from '@/components/ds/Button'
import { useState } from 'react'

type Props = {
  action: () => Promise<unknown>
  confirmText: string
  label?: string
  size?: 'sm' | 'md' | 'lg'
}

export function DeleteButton({ action, confirmText, label = 'Eliminar', size = 'sm' }: Props) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <div>
      <Button
        type="button"
        variant="danger"
        size={size}
        loading={pending}
        onClick={async () => {
          if (!confirm(confirmText)) return
          setError(null)
          setPending(true)
          try {
            await action()
          } catch {
            setError('No se pudo eliminar. Intentá nuevamente.')
          } finally {
            setPending(false)
          }
        }}
      >
        {label}
      </Button>
      {error && (
        <div role="alert">
          <Alert tone="danger">{error}</Alert>
        </div>
      )}
    </div>
  )
}
