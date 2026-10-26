import { prisma } from '@/infra/db/client'
import { redirect } from 'next/navigation'
import { cache } from 'react'
import { auth } from './config'
import { credentialVersion } from './credentials'

export const getBuildingAdmin = cache(async () => {
  const session = await auth()
  if (!session?.user.id) return null
  const admin = await prisma.buildingAdmin.findUnique({
    where: { id: session.user.id },
    select: { id: true, name: true, email: true, passwordHash: true },
  })
  if (
    !admin?.passwordHash ||
    credentialVersion(admin.passwordHash) !== session.user.credentialVersion
  )
    return null
  return { id: admin.id, name: admin.name, email: admin.email }
})

export async function requireBuildingAdmin() {
  const admin = await getBuildingAdmin()
  if (!admin) redirect('/login')
  return admin
}
