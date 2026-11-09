import { z } from 'zod'

import { hashPassword } from '@/infra/auth/password'
import { prisma } from '@/infra/db/client'

/**
 * Admin provisioning for the Evon team (no panel screen yet). Used by `pnpm admin:*` scripts.
 *
 * Plain English: a new customer needs a login row in building_admins and, for each of their
 * breakers, a row in meter_device_registrations so the panel lets them attach it. These helpers do
 * exactly that, with the same email normalization the login uses.
 */

const emailSchema = z
  .string()
  .trim()
  .email('Email inválido')
  .max(254)
  .transform((value) => value.toLowerCase())

export const MIN_PASSWORD_LENGTH = 10

export class ProvisioningError extends Error {}

function parseEmail(email: string): string {
  const parsed = emailSchema.safeParse(email)
  if (!parsed.success)
    throw new ProvisioningError(parsed.error.issues[0]?.message ?? 'Email inválido')
  return parsed.data
}

/**
 * Create an administrator, or update the name and password of an existing one. Changing the
 * password signs that administrator out of every open session.
 */
export async function upsertBuildingAdmin(input: {
  email: string
  name?: string
  password: string
}): Promise<{ id: string; email: string; created: boolean }> {
  const email = parseEmail(input.email)
  if (input.password.length < MIN_PASSWORD_LENGTH)
    throw new ProvisioningError(`La contraseña necesita al menos ${MIN_PASSWORD_LENGTH} caracteres`)
  const passwordHash = await hashPassword(input.password)
  const existing = await prisma.buildingAdmin.findUnique({ where: { email }, select: { id: true } })
  if (existing) {
    await prisma.buildingAdmin.update({
      where: { id: existing.id },
      data: { passwordHash, ...(input.name?.trim() ? { name: input.name.trim() } : {}) },
    })
    return { id: existing.id, email, created: false }
  }
  const name = input.name?.trim()
  if (!name) throw new ProvisioningError('Falta el nombre del administrador')
  const created = await prisma.buildingAdmin.create({
    data: { email, name, passwordHash },
    select: { id: true },
  })
  return { id: created.id, email, created: true }
}

/**
 * Allow an administrator to attach a Tuya device in the panel. A device registered to another
 * administrator is refused instead of silently moved.
 */
export async function registerDevice(input: {
  email: string
  providerDeviceId: string
}): Promise<{ created: boolean }> {
  const email = parseEmail(input.email)
  const providerDeviceId = input.providerDeviceId.trim()
  if (providerDeviceId.length === 0 || providerDeviceId.length > 120)
    throw new ProvisioningError('ID de Tuya inválido')
  const admin = await prisma.buildingAdmin.findUnique({ where: { email }, select: { id: true } })
  if (!admin) throw new ProvisioningError(`No existe el administrador ${email}`)
  const existing = await prisma.meterDeviceRegistration.findUnique({
    where: { providerDeviceId },
  })
  if (existing) {
    if (existing.buildingAdminId !== admin.id)
      throw new ProvisioningError(
        `El medidor ${providerDeviceId} ya está habilitado para otro administrador`,
      )
    return { created: false }
  }
  await prisma.meterDeviceRegistration.create({
    data: { providerDeviceId, buildingAdminId: admin.id },
  })
  return { created: true }
}
