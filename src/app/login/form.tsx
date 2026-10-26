'use client'

import { Button } from '@/components/ds/Button'
import { Input } from '@/components/ds/Input'
import { Eye, EyeOff } from 'lucide-react'
import { useActionState, useState } from 'react'
import { login } from './actions'

export function LoginForm() {
  const [error, action, pending] = useActionState(login, null)
  const [showPassword, setShowPassword] = useState(false)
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
        type={showPassword ? 'text' : 'password'}
        autoComplete="current-password"
        required
        maxLength={256}
        suffix={
          <Button
            variant="ghost"
            size="sm"
            aria-label={showPassword ? 'Ocultar contraseña' : 'Mostrar contraseña'}
            aria-controls="password"
            aria-pressed={showPassword}
            onClick={() => setShowPassword((visible) => !visible)}
          >
            {showPassword ? <EyeOff aria-hidden="true" /> : <Eye aria-hidden="true" />}
          </Button>
        }
      />
      {error && <p role="alert">{error}</p>}
      <Button type="submit" loading={pending}>
        Ingresar
      </Button>
    </form>
  )
}
