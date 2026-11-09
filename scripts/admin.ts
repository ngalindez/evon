/**
 * Evon team CLI to provision customers without touching SQL.
 *
 *   pnpm admin:create --email admin@example.com --name "Nombre Apellido"
 *   pnpm admin:register-device --email admin@example.com --device eb95a3ca9ed32da384m4ds
 *
 * `create` asks for the password without showing it (or reads ADMIN_PASSWORD, for automation),
 * creates the administrator or updates an existing one's password. `register-device` lets that
 * administrator attach the Tuya device in the panel. Both act on the database in DATABASE_URL:
 * check it before running against production.
 */
import 'dotenv/config'
import { parseArgs } from 'node:util'

import { prisma } from '../src/infra/db/client'
import {
  MIN_PASSWORD_LENGTH,
  ProvisioningError,
  registerDevice,
  upsertBuildingAdmin,
} from '../src/server/provisioning'

function databaseHost(): string {
  try {
    return new URL(process.env.DATABASE_URL ?? '').host || '(sin DATABASE_URL)'
  } catch {
    return '(DATABASE_URL inválida)'
  }
}

/** Read a line from the terminal without echoing it. */
function promptHidden(question: string): Promise<string> {
  const { stdin, stdout } = process
  if (!stdin.isTTY)
    throw new ProvisioningError('Sin terminal: pasá la contraseña en ADMIN_PASSWORD')
  return new Promise((resolve, reject) => {
    let value = ''
    stdout.write(question)
    stdin.setRawMode(true)
    stdin.resume()
    stdin.setEncoding('utf8')
    const onData = (chunk: string) => {
      for (const char of chunk) {
        if (char === '\r' || char === '\n') {
          done()
          resolve(value)
          return
        }
        if (char === '\u0003') {
          done()
          reject(new ProvisioningError('Cancelado'))
          return
        }
        if (char === '\u007f' || char === '\b') value = value.slice(0, -1)
        else value += char
      }
    }
    const done = () => {
      stdin.off('data', onData)
      stdin.setRawMode(false)
      stdin.pause()
      stdout.write('\n')
    }
    stdin.on('data', onData)
  })
}

async function readPassword(): Promise<string> {
  if (process.env.ADMIN_PASSWORD) return process.env.ADMIN_PASSWORD
  const first = await promptHidden(`Contraseña (mínimo ${MIN_PASSWORD_LENGTH} caracteres): `)
  const second = await promptHidden('Repetila: ')
  if (first !== second) throw new ProvisioningError('Las contraseñas no coinciden')
  return first
}

async function main() {
  const [command, ...rest] = process.argv.slice(2)
  const { values } = parseArgs({
    args: rest,
    options: {
      email: { type: 'string' },
      name: { type: 'string' },
      device: { type: 'string', multiple: true },
    },
  })
  if (!values.email) throw new ProvisioningError('Falta --email')
  console.log(`Base de datos: ${databaseHost()}`)

  if (command === 'create') {
    const result = await upsertBuildingAdmin({
      email: values.email,
      name: values.name,
      password: await readPassword(),
    })
    console.log(
      result.created
        ? `✓ Administrador creado: ${result.email}`
        : `✓ Contraseña actualizada: ${result.email} (sus sesiones abiertas se cierran)`,
    )
    return
  }
  if (command === 'register-device') {
    if (!values.device?.length) throw new ProvisioningError('Falta --device')
    for (const providerDeviceId of values.device) {
      const result = await registerDevice({ email: values.email, providerDeviceId })
      console.log(
        result.created
          ? `✓ ${providerDeviceId} habilitado para ${values.email}`
          : `= ${providerDeviceId} ya estaba habilitado para ${values.email}`,
      )
    }
    return
  }
  throw new ProvisioningError('Comando desconocido. Usá "create" o "register-device".')
}

main()
  .catch((error) => {
    console.error(error instanceof ProvisioningError ? `✗ ${error.message}` : error)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
