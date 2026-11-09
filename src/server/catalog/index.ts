import { requireBuildingAdmin } from '@/infra/auth/session'
import type { Building } from '@prisma/client'

import type { DeviceStatus } from '@/components/ds/StatusDot'
import { prisma } from '@/infra/db/client'

export async function listBuildings(): Promise<Building[]> {
  const { id: buildingAdminId } = await requireBuildingAdmin()
  return prisma.building.findMany({
    where: { buildingAdminId },
    orderBy: { name: 'asc' },
  })
}

export async function listUnits(buildingId: string) {
  return prisma.unit.findMany({
    where: { buildingId, building: { buildingAdminId: (await requireBuildingAdmin()).id } },
    orderBy: { label: 'asc' },
  })
}

export type DeviceRow = {
  id: string
  uf: string
  buildingId: string
  buildingName: string
  label: string | null
  providerDeviceId: string
  status: DeviceStatus
  lastCounterKwh: string | null
  lastReadAt: Date | null
}

/** True when the stored provider response says the breaker was offline at read time. */
export function reportedOffline(rawPayload: unknown): boolean {
  if (typeof rawPayload !== 'object' || rawPayload === null) return false
  const device = (rawPayload as { device?: unknown }).device
  return (
    typeof device === 'object' &&
    device !== null &&
    (device as { online?: unknown }).online === false
  )
}

/**
 * Panel status of a device from its latest sample. A breaker that the provider reported offline
 * is "Desconectado" even with a fresh sample, because its counter may be stale.
 */
export function deriveStatus(
  readAt: Date | null,
  now: Date,
  rawPayload: unknown = null,
): DeviceStatus {
  if (!readAt) return 'offline'
  if (reportedOffline(rawPayload)) return 'disconnected'
  const ageMs = now.getTime() - readAt.getTime()
  const day = 24 * 60 * 60 * 1000
  if (ageMs < day) return 'online'
  if (ageMs < 7 * day) return 'idle'
  return 'offline'
}

export async function listDeviceRows(
  buildingId?: string,
  now: Date = new Date(),
): Promise<DeviceRow[]> {
  const devices = await prisma.meterDevice.findMany({
    where: {
      unit: { buildingId, building: { buildingAdminId: (await requireBuildingAdmin()).id } },
    },
    include: {
      unit: { select: { label: true, buildingId: true, building: { select: { name: true } } } },
      samples: { orderBy: { readAt: 'desc' }, take: 1 },
    },
    orderBy: [{ unit: { label: 'asc' } }],
  })

  return devices.map((d) => {
    const latest = d.samples[0] ?? null
    return {
      id: d.id,
      uf: d.unit.label,
      buildingId: d.unit.buildingId,
      buildingName: d.unit.building.name,
      label: d.label,
      providerDeviceId: d.providerDeviceId,
      status: deriveStatus(latest?.readAt ?? null, now, latest?.rawPayload),
      lastCounterKwh: latest ? latest.counterKwh.toString() : null,
      lastReadAt: latest?.readAt ?? null,
    }
  })
}

export type BuildingInput = {
  name: string
  address?: string | null
  distribuidora: string
  exportProfile?: string
  timezone?: string
}

export async function getBuilding(id: string) {
  return prisma.building.findUnique({
    where: { id, buildingAdminId: (await requireBuildingAdmin()).id },
  })
}

export async function createBuilding(input: BuildingInput) {
  const { id: buildingAdminId } = await requireBuildingAdmin()
  return prisma.building.create({
    data: {
      buildingAdminId,
      name: input.name,
      address: input.address ?? null,
      distribuidora: input.distribuidora,
      exportProfile: input.exportProfile ?? 'generic',
      timezone: input.timezone ?? 'America/Argentina/Buenos_Aires',
    },
  })
}

export async function updateBuilding(id: string, input: BuildingInput) {
  return prisma.building.update({
    where: { id, buildingAdminId: (await requireBuildingAdmin()).id },
    data: {
      name: input.name,
      address: input.address ?? null,
      distribuidora: input.distribuidora,
      exportProfile: input.exportProfile ?? 'generic',
      timezone: input.timezone ?? 'America/Argentina/Buenos_Aires',
    },
  })
}

export async function deleteBuilding(id: string) {
  return prisma.building.delete({
    where: { id, buildingAdminId: (await requireBuildingAdmin()).id },
  })
}

export async function listBuildingsWithCounts() {
  const { id: buildingAdminId } = await requireBuildingAdmin()
  const buildings = await prisma.building.findMany({
    where: { buildingAdminId },
    include: {
      _count: { select: { units: true } },
    },
    orderBy: { name: 'asc' },
  })
  const deviceCounts = await prisma.meterDevice.groupBy({
    by: ['unitId'],
    where: { unit: { building: { buildingAdminId } } },
    _count: { unitId: true },
  })
  const deviceCountByUnit = new Map(deviceCounts.map((d) => [d.unitId, d._count.unitId]))
  const unitsByBuilding = await prisma.unit.findMany({
    where: { buildingId: { in: buildings.map((b) => b.id) } },
    select: { id: true, buildingId: true },
  })
  const deviceCountByBuilding = new Map<string, number>()
  for (const u of unitsByBuilding) {
    deviceCountByBuilding.set(
      u.buildingId,
      (deviceCountByBuilding.get(u.buildingId) ?? 0) + (deviceCountByUnit.get(u.id) ?? 0),
    )
  }
  return buildings.map((b) => ({
    ...b,
    unitCount: b._count.units,
    deviceCount: deviceCountByBuilding.get(b.id) ?? 0,
  }))
}

export type UnitInput = {
  label: string
  ownerName?: string | null
  externalRef?: string | null
}

export async function getUnit(id: string) {
  return prisma.unit.findUnique({
    where: { id, building: { buildingAdminId: (await requireBuildingAdmin()).id } },
  })
}

export async function createUnit(buildingId: string, input: UnitInput) {
  return prisma.unit.create({
    data: {
      building: { connect: { id: buildingId, buildingAdminId: (await requireBuildingAdmin()).id } },
      label: input.label,
      ownerName: input.ownerName ?? null,
      externalRef: input.externalRef ?? null,
    },
  })
}

export async function updateUnit(id: string, input: UnitInput) {
  return prisma.unit.update({
    where: { id, building: { buildingAdminId: (await requireBuildingAdmin()).id } },
    data: {
      label: input.label,
      ownerName: input.ownerName ?? null,
      externalRef: input.externalRef ?? null,
    },
  })
}

export async function deleteUnit(id: string) {
  return prisma.unit.delete({
    where: { id, building: { buildingAdminId: (await requireBuildingAdmin()).id } },
  })
}

export async function listUnitsForBuilding(buildingId: string) {
  return prisma.unit.findMany({
    where: { buildingId, building: { buildingAdminId: (await requireBuildingAdmin()).id } },
    include: {
      _count: { select: { meterDevices: true } },
      meterDevices: {
        select: { id: true, label: true, providerDeviceId: true },
        orderBy: { providerDeviceId: 'asc' },
      },
    },
    orderBy: { label: 'asc' },
  })
}

export type MeterDeviceInput = {
  unitId: string
  providerDeviceId: string
  label?: string | null
}

export async function getMeterDevice(id: string) {
  return prisma.meterDevice.findUnique({
    where: { id, unit: { building: { buildingAdminId: (await requireBuildingAdmin()).id } } },
    include: {
      unit: { select: { id: true, label: true, buildingId: true } },
    },
  })
}

export async function createMeterDevice(input: MeterDeviceInput) {
  const { id: buildingAdminId } = await requireBuildingAdmin()
  await requireDeviceRegistration(input.providerDeviceId, buildingAdminId)
  return prisma.meterDevice.create({
    data: {
      unit: { connect: { id: input.unitId, building: { buildingAdminId } } },
      providerDeviceId: input.providerDeviceId,
      label: input.label ?? null,
    },
  })
}

export async function updateMeterDevice(id: string, input: MeterDeviceInput) {
  const { id: buildingAdminId } = await requireBuildingAdmin()
  await requireDeviceRegistration(input.providerDeviceId, buildingAdminId)
  return prisma.meterDevice.update({
    where: { id, unit: { building: { buildingAdminId } } },
    data: {
      unit: { connect: { id: input.unitId, building: { buildingAdminId } } },
      providerDeviceId: input.providerDeviceId,
      label: input.label ?? null,
    },
  })
}

export async function deleteMeterDevice(id: string) {
  return prisma.meterDevice.delete({
    where: { id, unit: { building: { buildingAdminId: (await requireBuildingAdmin()).id } } },
  })
}

async function requireDeviceRegistration(providerDeviceId: string, buildingAdminId: string) {
  const registration = await prisma.meterDeviceRegistration.findFirst({
    where: { providerDeviceId, buildingAdminId },
  })
  if (!registration) throw new Error('El medidor no está habilitado para tu administración.')
}
