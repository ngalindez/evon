import type { DefaultSession } from 'next-auth'

declare module 'next-auth' {
  interface User {
    credentialVersion?: string
  }
  interface Session {
    user: DefaultSession['user'] & { id: string; credentialVersion: string }
  }
}
