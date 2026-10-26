import { beforeEach, expect, it, vi } from 'vitest'

const mocks = vi.hoisted(() => ({ auth: vi.fn(), findUnique: vi.fn() }))
vi.mock('./config', () => ({ auth: mocks.auth }))
vi.mock('@/infra/db/client', () => ({
  prisma: { buildingAdmin: { findUnique: mocks.findUnique } },
}))
vi.mock('next/navigation', () => ({
  redirect: (path: string) => {
    throw new Error(`redirect:${path}`)
  },
}))

import { credentialVersion } from './credentials'
import { getBuildingAdmin, requireBuildingAdmin } from './session'

beforeEach(() => vi.clearAllMocks())

it('requires a current account and credential version and returns no password data', async () => {
  const admin = { id: 'a', name: 'A', email: 'a@example.test', passwordHash: 'stored-hash' }
  mocks.auth.mockResolvedValue({
    user: { id: 'a', credentialVersion: credentialVersion(admin.passwordHash) },
  })
  mocks.findUnique.mockResolvedValue(admin)
  expect(await getBuildingAdmin()).toEqual({ id: 'a', name: 'A', email: 'a@example.test' })
  mocks.findUnique.mockResolvedValue({ ...admin, passwordHash: 'replacement-hash' })
  expect(await getBuildingAdmin()).toBeNull()
  mocks.findUnique.mockResolvedValue({ ...admin, passwordHash: null })
  expect(await getBuildingAdmin()).toBeNull()
  mocks.findUnique.mockResolvedValue(null)
  expect(await getBuildingAdmin()).toBeNull()
})

it('rejects unauthenticated requests before querying accounts', async () => {
  mocks.auth.mockResolvedValue(null)
  await expect(requireBuildingAdmin()).rejects.toThrow('redirect:/login')
  expect(mocks.findUnique).not.toHaveBeenCalled()
})
