import { monthLabel, parseMonthKey, shiftMonthKey } from '@/lib/panel'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import Link from 'next/link'

function shortMonth(key: string) {
  const { year, month } = parseMonthKey(key)
  return monthLabel(year, month).split(' de ')[0]
}

export function MonthNav({
  month,
  bounds,
  path,
  query = {},
}: {
  month: string
  bounds: { min: string; max: string }
  path: string
  query?: Record<string, string>
}) {
  const previous = shiftMonthKey(month, -1)
  const next = shiftMonthKey(month, 1)
  const href = (target: string) => `${path}?${new URLSearchParams({ ...query, month: target })}`
  return (
    <nav className="evk-month-nav" aria-label="Cambiar de mes">
      {previous >= bounds.min && (
        <Link href={href(previous)}>
          <ChevronLeft size={16} aria-hidden="true" />
          {shortMonth(previous)}
        </Link>
      )}
      {next <= bounds.max && (
        <Link href={href(next)}>
          {shortMonth(next)}
          <ChevronRight size={16} aria-hidden="true" />
        </Link>
      )}
    </nav>
  )
}
