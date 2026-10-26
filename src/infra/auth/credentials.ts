import { createHash } from 'node:crypto'
import { prisma } from '@/infra/db/client'
import { z } from 'zod'
import { verifyPassword } from './password'

const credentialsSchema = z.object({
  email: z
    .string()
    .trim()
    .email()
    .max(254)
    .transform((value) => value.toLowerCase()),
  password: z.string().min(1).max(256),
})
const dummyHash = `scrypt$${'0'.repeat(32)}$${'0'.repeat(128)}`

export function credentialVersion(passwordHash: string): string {
  return createHash('sha256').update(passwordHash).digest('hex')
}

export async function authenticateCredentials(credentials: unknown) {
  const parsed = credentialsSchema.safeParse(credentials)
  if (!parsed.success) return null
  const { email, password } = parsed.data
  const key = createHash('sha256').update(email).digest('hex')
  await prisma.$executeRaw`DELETE FROM login_attempts WHERE expires_at <= NOW()`
  const [attempt] = await prisma.$queryRaw<Array<{ attempts: number }>>`
    INSERT INTO login_attempts (key, attempts, expires_at)
    VALUES (${key}, 1, NOW() + INTERVAL '15 minutes')
    ON CONFLICT (key) DO UPDATE SET
      attempts = CASE WHEN login_attempts.expires_at <= NOW() THEN 1 ELSE login_attempts.attempts + 1 END,
      expires_at = CASE WHEN login_attempts.expires_at <= NOW() THEN NOW() + INTERVAL '15 minutes' ELSE login_attempts.expires_at END
    RETURNING attempts
  `
  if (attempt.attempts > 10) return null
  const admin = await prisma.buildingAdmin.findUnique({ where: { email } })
  const valid = await verifyPassword(password, admin?.passwordHash ?? dummyHash)
  if (!admin?.passwordHash || !valid) return null
  return {
    id: admin.id,
    name: admin.name,
    email: admin.email,
    credentialVersion: credentialVersion(admin.passwordHash),
  }
}
