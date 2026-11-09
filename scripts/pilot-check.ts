/**
 * Pre-pilot checklist: `pnpm pilot:check [--device <tuyaId> ...] [--skip-r2] [--send-test]`.
 *
 * Read-only except for one test object written to and deleted from R2 (skip with --skip-r2) and,
 * with --send-test, one email to OPS_ALERT_EMAIL. Prints ✓ (ok), ! (warning) or ✗ (blocks the
 * pilot) per check and exits 1 when anything blocks. Never prints secret values.
 *
 * --device adds Tuya IDs to read even if they are not in the database yet (e.g. before the
 * building is set up in the panel).
 */
import 'dotenv/config'
import { parseArgs } from 'node:util'
import { Resend } from 'resend'

import { TuyaConnector } from '../src/connectors/tuya/tuya-connector'
import { getEnv } from '../src/infra/config/env'
import { prisma } from '../src/infra/db/client'
import { deleteObject, putObject } from '../src/infra/storage/r2'
import { argentinaClock, billingPeriodWindow } from '../src/lib/billing-period'
import { daysWithoutSample } from '../src/server/metering'
import { previousBillingMonth } from '../src/server/orchestration/billing-cycle'
import {
  BILLING_CLASSIFICATION,
  DISTRIBUIDORAS,
  normalizeDistribuidora,
} from '../src/server/tariffs'

const GAP_WINDOW_DAYS = 14
let blocking = 0

function ok(message: string) {
  console.log(`  ✓ ${message}`)
}
function warn(message: string) {
  console.log(`  ! ${message}`)
}
function fail(message: string) {
  blocking++
  console.log(`  ✗ ${message}`)
}
function section(title: string) {
  console.log(`\n${title}`)
}
const errorMessage = (error: unknown) => (error instanceof Error ? error.message : String(error))

async function main() {
  const { values } = parseArgs({
    options: {
      device: { type: 'string', multiple: true },
      'skip-r2': { type: 'boolean' },
      'send-test': { type: 'boolean' },
    },
  })

  section('Variables de entorno')
  let env: ReturnType<typeof getEnv>
  try {
    env = getEnv()
    ok('Obligatorias presentes (base, AUTH_SECRET, CRON_SECRET, Tuya)')
  } catch (error) {
    fail(errorMessage(error))
    return
  }
  const r2Ready = Boolean(
    env.R2_ACCOUNT_ID && env.R2_ACCESS_KEY_ID && env.R2_SECRET_ACCESS_KEY && env.R2_BUCKET,
  )
  if (r2Ready) ok('R2 configurado')
  else fail('Falta R2: el cierre automático falla en el paso de archivos')
  const emailReady = Boolean(env.RESEND_API_KEY && env.EMAIL_FROM)
  if (emailReady) ok(`Resend configurado, remitente ${env.EMAIL_FROM}`)
  else fail('Falta RESEND_API_KEY o EMAIL_FROM: el cierre automático falla al enviar el email')
  if (env.OPS_ALERT_EMAIL) ok(`Alertas del equipo a ${env.OPS_ALERT_EMAIL}`)
  else warn('Falta OPS_ALERT_EMAIL: las alertas solo quedan en los logs')
  try {
    ok(`Base de datos: ${new URL(env.DATABASE_URL).host}`)
  } catch {
    warn('DATABASE_URL no se puede interpretar')
  }

  section('Datos en la base')
  const buildings = await prisma.building.findMany({
    orderBy: { name: 'asc' },
    include: {
      buildingAdmin: { select: { email: true, passwordHash: true } },
      units: {
        orderBy: { label: 'asc' },
        include: { meterDevices: { select: { id: true, providerDeviceId: true } } },
      },
    },
  })
  if (buildings.length === 0) warn('No hay consorcios cargados')
  const registrations = new Map(
    (await prisma.meterDeviceRegistration.findMany()).map((r) => [
      r.providerDeviceId,
      r.buildingAdminId,
    ]),
  )
  const since = new Date(Date.now() - (GAP_WINDOW_DAYS + 1) * 24 * 60 * 60 * 1000)
  const now = new Date()
  const devicesToRead = new Set(values.device ?? [])
  const adminsWithoutPassword = new Set(
    buildings.filter((b) => !b.buildingAdmin.passwordHash).map((b) => b.buildingAdmin.email),
  )
  for (const email of adminsWithoutPassword)
    fail(`${email} no tiene contraseña (pnpm admin:create --email ${email})`)
  for (const building of buildings) {
    console.log(`  ${building.name} (${building.buildingAdmin.email})`)
    if (
      !(DISTRIBUIDORAS as readonly string[]).includes(
        normalizeDistribuidora(building.distribuidora),
      )
    )
      fail(`    Distribuidora inválida: "${building.distribuidora}"`)
    if (building.units.length === 0) {
      fail('    Sin unidades: el cierre falla todos los días')
      continue
    }
    for (const unit of building.units) {
      if (!unit.externalRef)
        warn(`    ${unit.label}: sin referencia en expensas (el CSV usa el nombre)`)
      if (unit.meterDevices.length === 0) warn(`    ${unit.label}: sin medidor, va a quedar en $ 0`)
      for (const device of unit.meterDevices) {
        devicesToRead.add(device.providerDeviceId)
        if (registrations.get(device.providerDeviceId) !== building.buildingAdminId)
          warn(`    ${device.providerDeviceId}: sin registro para este administrador`)
        const samples = await prisma.meterSample.findMany({
          where: { deviceId: device.id, readAt: { gte: since } },
          select: { readAt: true },
          orderBy: { readAt: 'desc' },
        })
        const latest = samples[0]?.readAt
        if (!latest) fail(`    ${device.providerDeviceId}: sin lecturas en ${GAP_WINDOW_DAYS} días`)
        else if (now.getTime() - latest.getTime() > 26 * 60 * 60 * 1000)
          fail(`    ${device.providerDeviceId}: última lectura ${latest.toISOString()}`)
        const gaps = daysWithoutSample(
          samples.map((s) => s.readAt),
          GAP_WINDOW_DAYS,
          now,
        )
        if (latest && gaps.length > 0)
          warn(`    ${device.providerDeviceId}: días sin lectura ${gaps.join(', ')}`)
        else if (latest) ok(`    ${device.providerDeviceId}: lecturas diarias completas`)
      }
    }
  }

  section('Tarifas ENRE (G1)')
  const local = argentinaClock(now)
  const months = [
    previousBillingMonth(now),
    { year: local.getUTCFullYear(), month: local.getUTCMonth() + 1 },
  ]
  const needed = new Set(
    buildings.length > 0
      ? buildings.map((b) => normalizeDistribuidora(b.distribuidora))
      : DISTRIBUIDORAS,
  )
  for (const { year, month } of months) {
    for (const distribuidora of needed) {
      const tariff = await prisma.tariff.findUnique({
        where: {
          distribuidora_classification_effectiveFrom: {
            distribuidora,
            classification: BILLING_CLASSIFICATION,
            effectiveFrom: billingPeriodWindow(year, month).from,
          },
        },
      })
      const label = `${distribuidora} ${BILLING_CLASSIFICATION} ${month}/${year}`
      if (tariff) ok(`${label}: $ ${tariff.pricePerKwh.toString()} / kWh`)
      else warn(`${label}: todavía no está (sin ella no se puede cerrar ese mes)`)
    }
  }

  section('Tuya')
  const connector = new TuyaConnector()
  let authenticated = false
  try {
    await connector.authenticate()
    authenticated = true
    ok(`Token obtenido de ${env.TUYA_API_BASE}`)
  } catch (error) {
    fail(`No se pudo autenticar en ${env.TUYA_API_BASE}: ${errorMessage(error)}`)
  }
  if (authenticated && devicesToRead.size === 0)
    warn('No hay medidores para leer (usá --device <id>)')
  for (const providerDeviceId of authenticated ? devicesToRead : []) {
    try {
      const reading = await connector.readCounter(providerDeviceId)
      const scale = (reading.raw as { scale?: unknown }).scale
      if (reading.online)
        ok(`${providerDeviceId}: online, contador ${reading.counterKwh} kWh (escala ${scale})`)
      else fail(`${providerDeviceId}: DESCONECTADO, último contador ${reading.counterKwh} kWh`)
    } catch (error) {
      fail(`${providerDeviceId}: ${errorMessage(error)}`)
    }
  }

  section('Cloudflare R2')
  if (values['skip-r2']) warn('Omitido (--skip-r2)')
  else if (!r2Ready) fail('Sin configurar')
  else {
    const key = `pilot-check/${now.toISOString()}.txt`
    try {
      await putObject(key, new TextEncoder().encode('evon pilot check'), 'text/plain')
      await deleteObject(key)
      ok(`Escritura y borrado en el bucket ${env.R2_BUCKET}`)
    } catch (error) {
      fail(`R2 rechazó la prueba: ${errorMessage(error)}`)
    }
  }

  section('Email (Resend)')
  if (!values['send-test']) warn('Configuración revisada; usá --send-test para mandar un email')
  else if (!emailReady || !env.OPS_ALERT_EMAIL)
    fail('Falta RESEND_API_KEY, EMAIL_FROM u OPS_ALERT_EMAIL')
  else {
    const to = env.OPS_ALERT_EMAIL.split(',')
      .map((a) => a.trim())
      .filter(Boolean)
    const result = await new Resend(env.RESEND_API_KEY).emails.send({
      from: env.EMAIL_FROM as string,
      to,
      subject: '[Evon] Prueba del chequeo previo al piloto',
      text: 'Si te llegó este email, Resend y el remitente funcionan.',
    })
    if (result.error) fail(`Resend rechazó el email: ${result.error.message}`)
    else ok(`Email enviado a ${to.join(', ')}`)
  }

  console.log(
    blocking === 0
      ? '\nListo: nada bloquea el piloto.'
      : `\n${blocking} problema(s) bloquean el piloto.`,
  )
}

main()
  .catch((error) => {
    console.error(error)
    blocking++
  })
  .finally(async () => {
    await prisma.$disconnect()
    process.exitCode = blocking === 0 ? 0 : 1
  })
