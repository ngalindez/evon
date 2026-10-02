'use client'

import { Alert } from '@/components/ds/Alert'
import { Button } from '@/components/ds/Button'
import { Card } from '@/components/ds/Card'
import Link from 'next/link'
import { type ReactNode, useState } from 'react'

export type FormAction = (data: FormData) => Promise<{ ok: true } | { ok: false; error: string }>

type Props = {
  action: FormAction
  submitLabel: string
  cancelHref: string
  children: ReactNode
  disabled?: boolean
}

export function ActionForm({ action, submitLabel, cancelHref, children, disabled }: Props) {
  const [pending, setPending] = useState(false)
  const [error, setError] = useState<string | null>(null)
  return (
    <Card padded className="evk-form-card">
      <form
        className="evk-form"
        onSubmit={async (event) => {
          event.preventDefault()
          if (pending) return
          const data = new FormData(event.currentTarget)
          setPending(true)
          setError(null)
          try {
            const result = await action(data)
            if (!result.ok) setError(result.error)
          } catch {
            setError('No se pudo guardar. Revisá los datos e intentá nuevamente.')
          } finally {
            setPending(false)
          }
        }}
      >
        {error && (
          <div role="alert">
            <Alert tone="danger" title="Revisá los datos">
              {error}
            </Alert>
          </div>
        )}
        <fieldset disabled={pending} className="evk-form-fields">
          {children}
        </fieldset>
        <div className="evk-actions">
          <Button type="submit" loading={pending} disabled={disabled}>
            {submitLabel}
          </Button>
          <Link href={cancelHref} className="evon-btn evon-btn--ghost evon-btn--md">
            Cancelar
          </Link>
        </div>
      </form>
    </Card>
  )
}
