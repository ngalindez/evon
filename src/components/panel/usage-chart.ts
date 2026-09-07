export function formatChartNumber(value: number): string {
  return value.toLocaleString('es-AR', { maximumFractionDigits: 3 })
}

export function chartTicks(count: number, width: number): number[] {
  if (count === 0) return []
  const slots = Math.min(count, Math.max(1, Math.floor((width - 64) / 72)))
  const interval = Math.ceil(count / slots)
  return Array.from({ length: Math.ceil(count / interval) }, (_, index) => index * interval)
}
