import { describe, expect, it } from 'vitest'

import { readActionFailureMessage, toUserFacingError } from './read-action-result'

const DEFAULT_READ_ERROR = 'No se pudo leer el dispositivo.'

describe('toUserFacingError', () => {
  it('replaces Shelly TODO stubs with a plain message', () => {
    expect(toUserFacingError('TODO(evon): ShellyConnector.authenticate')).toBe(
      'Todavía no podemos conectar con Shelly Cloud.',
    )
  })

  it('replaces NotImplementedError messages', () => {
    expect(toUserFacingError('EwelinkConnector is not implemented yet')).toBe(
      'Todavía no podemos conectar con eWeLink.',
    )
  })

  it('simplifies Tuya API errors', () => {
    expect(toUserFacingError('Tuya API error (28841002): device not found')).toBe(
      'No se encontró el dispositivo en Tuya. Verificá el Device ID.',
    )
  })

  it('hides unknown server errors', () => {
    expect(
      toUserFacingError(
        'Invalid environment variables: [{ "path": [ "TUYA_API_BASE" ], "message": "Required" }]',
      ),
    ).toBe(DEFAULT_READ_ERROR)
  })
})

describe('readActionFailureMessage', () => {
  it('returns null on success', () => {
    expect(readActionFailureMessage({ ok: true }, undefined)).toBeNull()
  })

  it('shows the user-facing message returned by the server', () => {
    expect(
      readActionFailureMessage(
        { ok: false, error: 'Todavía no podemos conectar con Shelly Cloud.' },
        undefined,
      ),
    ).toBe('Todavía no podemos conectar con Shelly Cloud.')
  })

  it('sanitizes thrown Error messages', () => {
    expect(
      readActionFailureMessage(undefined, new Error('TODO(evon): ShellyConnector.authenticate')),
    ).toBe('Todavía no podemos conectar con Shelly Cloud.')
  })
})
