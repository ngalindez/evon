const SEPARATOR = '. '
const GROUPED_SUFFIX = ' por lecturas faltantes'

export type LineNotes = { unbilled: string[]; grouped: string[] }

export function unbilledDeviceNote(providerDeviceId: string, reason: string): string {
  return `${providerDeviceId} sin cobrar: ${reason}`
}

export function groupedIntervalNote(
  providerDeviceId: string,
  from: string,
  through: string,
): string {
  return `${providerDeviceId}: consumo agrupado del ${from} al ${through}${GROUPED_SUFFIX}`
}

export function joinLineNotes(notes: string[]): string | null {
  return notes.length > 0 ? notes.join(SEPARATOR) : null
}

/** Splits a persisted `billing_lines.detail`; an unrecognized note counts as unbilled. */
export function parseLineNotes(detail: string | null): LineNotes {
  const notes = detail ? detail.split(SEPARATOR) : []
  return {
    unbilled: notes.filter((note) => !note.endsWith(GROUPED_SUFFIX)),
    grouped: notes.filter((note) => note.endsWith(GROUPED_SUFFIX)),
  }
}

export function hasUnbilledDevices(detail: string | null): boolean {
  return parseLineNotes(detail).unbilled.length > 0
}
