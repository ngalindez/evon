const READ_ERRORS = {
  default: 'No se pudo leer el dispositivo.',
  shellyUnavailable: 'Todavía no podemos conectar con Shelly Cloud.',
  ewelinkUnavailable: 'Todavía no podemos conectar con eWeLink.',
  unavailable: 'Esta operación todavía no está disponible.',
  missingTuyaCredentials:
    'Faltan credenciales de Tuya. Revisá Access Key y Secret Key en la conexión cloud.',
  invalidTuyaCredentials: 'Las credenciales de Tuya no son válidas.',
  tuyaDeviceNotFound: 'No se encontró el dispositivo en Tuya. Verificá el Device ID.',
  tuyaPermissionDenied:
    'Sin permiso para acceder al dispositivo en Tuya. Verificá credenciales y Device ID.',
  tuyaRejected: 'El cloud de Tuya rechazó la lectura. Verificá credenciales y Device ID.',
  incompatibleMeter:
    'El dispositivo no reportó consumo acumulado. Verificá que sea un medidor compatible.',
  tuyaUnavailable: 'No se pudo contactar al cloud de Tuya. Intentá de nuevo en unos minutos.',
  corruptCredentials:
    'Las credenciales guardadas están corruptas. Volvé a cargar la conexión cloud.',
  tuyaReadFailed: 'No se pudo leer el dispositivo en Tuya. Verificá credenciales y Device ID.',
} as const

type UserFacingReadError = (typeof READ_ERRORS)[keyof typeof READ_ERRORS]

export type ReadActionResult = { ok: true } | { ok: false; error: UserFacingReadError }

/** Turn connector/server errors into short Spanish messages for the panel. */
export function toUserFacingError(error: unknown): UserFacingReadError {
  const trimmed =
    typeof error === 'string' ? error.trim() : error instanceof Error ? error.message.trim() : ''
  if (!trimmed) return READ_ERRORS.default

  if (/^TODO\(evon\):\s*ShellyConnector/i.test(trimmed)) {
    return READ_ERRORS.shellyUnavailable
  }
  if (/^TODO\(evon\):\s*EwelinkConnector/i.test(trimmed)) {
    return READ_ERRORS.ewelinkUnavailable
  }
  if (/^TODO\(evon\):/i.test(trimmed)) {
    return READ_ERRORS.unavailable
  }
  if (/ is not implemented yet$/i.test(trimmed)) {
    if (/Shelly/i.test(trimmed)) return READ_ERRORS.shellyUnavailable
    if (/Ewelink/i.test(trimmed)) return READ_ERRORS.ewelinkUnavailable
    return READ_ERRORS.unavailable
  }
  if (/credentials must include "accessKey"/i.test(trimmed)) {
    return READ_ERRORS.missingTuyaCredentials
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
  if (/Las credenciales guardadas no son JSON válido/i.test(trimmed)) {
    return READ_ERRORS.corruptCredentials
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
