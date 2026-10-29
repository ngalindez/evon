import NextAuth from 'next-auth'
import Credentials from 'next-auth/providers/credentials'
import { authenticateCredentials } from './credentials'

export const { handlers, auth, signIn, signOut } = NextAuth({
  session: { strategy: 'jwt', maxAge: 30 * 24 * 60 * 60 },
  trustHost: true,
  pages: { signIn: '/login' },
  providers: [
    Credentials({ credentials: { email: {}, password: {} }, authorize: authenticateCredentials }),
  ],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.sub = user.id
        token.credentialVersion = user.credentialVersion
      }
      return token
    },
    session({ session, token }) {
      session.user.id = token.sub ?? ''
      session.user.credentialVersion =
        typeof token.credentialVersion === 'string' ? token.credentialVersion : ''
      return session
    },
  },
})
