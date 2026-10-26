import { execFileSync } from 'node:child_process'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import config from '../../../vercel.json'

it.each(['preview', 'production', 'development'])(
  'only production builds run database migrations (%s)',
  (environment) => {
    const directory = mkdtempSync(join(tmpdir(), 'evon-build-'))
    const log = join(directory, 'commands')
    try {
      for (const command of ['prisma', 'next']) {
        writeFileSync(
          join(directory, command),
          `#!/bin/sh\nprintf '%s\\n' '${command}'" $*" >> "$BUILD_TEST_LOG"\n`,
          { mode: 0o700 },
        )
      }
      execFileSync('/bin/sh', ['-c', config.buildCommand], {
        env: {
          ...process.env,
          PATH: `${directory}:${process.env.PATH}`,
          BUILD_TEST_LOG: log,
          VERCEL_ENV: environment,
        },
      })
      expect(readFileSync(log, 'utf8').trim().split('\n')).toEqual(
        environment === 'production'
          ? ['prisma generate', 'prisma migrate deploy', 'next build']
          : ['prisma generate', 'next build'],
      )
    } finally {
      rmSync(directory, { recursive: true, force: true })
    }
  },
)
