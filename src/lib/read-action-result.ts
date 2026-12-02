const READ_ERRORS = {
  offline: 'El medidor está desconectado.',
  default: 'No se pudo leer el dispositivo.',
  unavailable: 'Esta operación todavía no está disponible.',
  invalidTuyaCredentials: 'Las credenciales de Tuya no son válidas.',
  tuyaDeviceNotFound: 'No se encontró el dispositivo en Tuya. Verificá el Device ID.',
  tuyaPermissionDenied:
    'Sin permiso para acceder al dispositivo en Tuya. Verificá credenciales y Device ID.',
  tuyaRejected: 'El cloud de Tuya rechazó la lectura. Verificá credenciales y Device ID.',
  incompatibleMeter:
    'El dispositivo no reportó consumo acumulado. Verificá que sea un medidor compatible.',
  tuyaUnavailable: 'No se pudo contactar al cloud de Tuya. Intentá de nuevo en unos minutos.',
  tuyaReadFailed: 'No se pudo leer el dispositivo en Tuya. Verificá credenciales y Device ID.',
} as const

type UserFacingReadError = (typeof READ_ERRORS)[keyof typeof READ_ERRORS]

export type ReadActionResult = { ok: true } | { ok: false; error: UserFacingReadError }

/** Turn connector/server errors into short Spanish messages for the panel. */
export function toUserFacingError(error: unknown): UserFacingReadError {
  const trimmed =
    typeof error === 'string' ? error.trim() : error instanceof Error ? error.message.trim() : ''
  if (trimmed === READ_ERRORS.offline) return READ_ERRORS.offline
  if (!trimmed) return READ_ERRORS.default

  if (/^TODO\(evon\):/i.test(trimmed)) {
    return READ_ERRORS.unavailable
  }
  if (/ is not implemented yet$/i.test(trimmed)) {
    return READ_ERRORS.unavailable
  }
  if (/Tuya HTTP 401/i.test(trimmed)) {
    return READ_ERRORS.invalidTuyaCredentials
  }
  if (/Tuya API error/i.test(trimmed)) {
    if (/not found|28841002/i.test(trimmed)) {
      return READ_ERRORS.tuyaDeviceNotFound
    }
    if (/permission|1106/i.test(trimmed)) {
      return READ_ERRORS.tuyaPermissionDenied
    }
    return READ_ERRORS.tuyaRejected
  }
  if (/returned no numeric total_forward_energy/i.test(trimmed)) {
    return READ_ERRORS.incompatibleMeter
  }
  if (/Tuya HTTP/i.test(trimmed)) {
    return READ_ERRORS.tuyaUnavailable
  }
  if (/^Tuya:/i.test(trimmed)) {
    return READ_ERRORS.tuyaReadFailed
  }

  return READ_ERRORS.default
}

export function readActionFailureMessage(
  result: ReadActionResult | undefined,
  thrown: unknown,
): string | null {
  if (thrown !== undefined) {
    return toUserFacingError(thrown)
  }
  if (result && !result.ok) {
    return result.error
  }
  return null
}
