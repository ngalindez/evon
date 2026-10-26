'use server'

import { signIn, signOut } from '@/infra/auth/config'
import { AuthError } from 'next-auth'

export async function login(_state: string | null, formData: FormData): Promise<string | null> {
  try {
    await signIn('credentials', {
      email: formData.get('email'),
      password: formData.get('password'),
      redirectTo: '/dashboard',
    })
  } catch (error) {
    if (error instanceof AuthError)
      return 'No pudimos iniciar sesión. Revisá tus datos o intentá nuevamente en unos minutos.'
    throw error
  }
  return null
}

export async function logout(): Promise<void> {
  await signOut({ redirectTo: '/login' })
}
