import { randomUUID } from 'node:crypto'
import { authenticateCredentials } from '@/infra/auth/credentials'
import { prisma } from '@/infra/db/client'
import { afterAll, describe, expect, it } from 'vitest'
import { registerDevice, upsertBuildingAdmin } from './index'

const databaseUrl = process.env.TEST_DATABASE_URL
const enabled =
  databaseUrl != null &&
  process.env.DATABASE_URL === databaseUrl &&
  new URL(databaseUrl).hostname === '127.0.0.1'
const emails: string[] = []

afterAll(async () => {
  if (!enabled) return
  await prisma.buildingAdmin.deleteMany({ where: { email: { in: emails } } })
  await prisma.$disconnect()
})

describe.runIf(enabled)('admin provisioning against PostgreSQL', () => {
  it('creates an administrator who can log in, and rotates the password', async () => {
    const email = `${randomUUID()}@example.test`
    emails.push(email)
    const created = await upsertBuildingAdmin({
      email: ` ${email.toUpperCase()} `,
      name: 'Piloto',
      password: 'first-password',
    })
    expect(created).toMatchObject({ email, created: true })
    expect(await authenticateCredentials({ email, password: 'first-password' })).toMatchObject({
      id: created.id,
    })

    const updated = await upsertBuildingAdmin({ email, password: 'second-password' })
    expect(updated).toMatchObject({ id: created.id, created: false })
    expect(await authenticateCredentials({ email, password: 'first-password' })).toBeNull()
    await expect(upsertBuildingAdmin({ email, password: 'short' })).rejects.toThrow('al menos')
  })

  it('registers a device once and refuses one that belongs to another administrator', async () => {
    const [a, b] = [`${randomUUID()}@example.test`, `${randomUUID()}@example.test`]
    emails.push(a, b)
    await upsertBuildingAdmin({ email: a, name: 'A', password: 'password-a-123' })
    await upsertBuildingAdmin({ email: b, name: 'B', password: 'password-b-123' })
    const device = randomUUID().replaceAll('-', '')

    expect(await registerDevice({ email: a, providerDeviceId: device })).toEqual({ created: true })
    expect(await registerDevice({ email: a, providerDeviceId: device })).toEqual({ created: false })
    await expect(registerDevice({ email: b, providerDeviceId: device })).rejects.toThrow(
      'otro administrador',
    )
    await expect(
      registerDevice({ email: `${randomUUID()}@example.test`, providerDeviceId: device }),
    ).rejects.toThrow('No existe')
  })
})
