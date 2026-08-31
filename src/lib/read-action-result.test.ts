import { describe, expect, it } from 'vitest'

import { readActionFailureMessage, toUserFacingError } from './read-action-result'

const DEFAULT_READ_ERROR = 'No se pudo leer el dispositivo.'

describe('toUserFacingError', () => {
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
        {
          ok: false,
          error: 'No se pudo leer el dispositivo en Tuya. Verificá credenciales y Device ID.',
        },
        undefined,
      ),
    ).toBe('No se pudo leer el dispositivo en Tuya. Verificá credenciales y Device ID.')
  })

  it('sanitizes thrown Error messages', () => {
    expect(readActionFailureMessage(undefined, new Error('Tuya: malformed status'))).toBe(
      'No se pudo leer el dispositivo en Tuya. Verificá credenciales y Device ID.',
    )
  })
})
