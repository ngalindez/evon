/** Distribuidoras whose ENRE tariffs Evon imports. A building must use one of these. */
export const DISTRIBUIDORAS = ['EDENOR', 'EDESUR'] as const
export type Distribuidora = (typeof DISTRIBUIDORAS)[number]

/** Canonical spelling of a stored distribuidora ("edesur " -> "EDESUR"). */
export function normalizeDistribuidora(value: string): string {
  return value.trim().toUpperCase()
}
