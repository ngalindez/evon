'use client'

import { Button } from '@/components/ds/Button'
import { Input } from '@/components/ds/Input'
import { useActionState } from 'react'
import { login } from './actions'

export function LoginForm() {
  const [error, action, pending] = useActionState(login, null)
  return (
    <form action={action} className="evk-form">
      <Input
        id="email"
        name="email"
        label="Email"
        type="email"
        autoComplete="username"
        required
        maxLength={254}
      />
      <Input
        id="password"
        name="password"
        label="Contraseña"
        type="password"
        autoComplete="current-password"
        required
        maxLength={256}
      />
      {error && <p role="alert">{error}</p>}
      <Button type="submit" loading={pending}>
        Ingresar
      </Button>
    </form>
  )
}
