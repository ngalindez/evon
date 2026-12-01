import { expect, it } from 'vitest'
import {
  groupedIntervalNote,
  hasUnbilledDevices,
  joinLineNotes,
  parseLineNotes,
  unbilledDeviceNote,
} from './line-notes'

const unbilled = unbilledDeviceNote('tuya-2', 'Falta la lectura de cierre del 2026-08-01')
const grouped = groupedIntervalNote('tuya-1', '2026-07-05', '2026-07-06')

it('separates unbilled devices from billed grouped intervals in a persisted detail', () => {
  const detail = joinLineNotes([unbilled, grouped])
  expect(detail).toBe(
    'tuya-2 sin cobrar: Falta la lectura de cierre del 2026-08-01. tuya-1: consumo agrupado del 2026-07-05 al 2026-07-06 por lecturas faltantes',
  )
  expect(parseLineNotes(detail)).toEqual({ unbilled: [unbilled], grouped: [grouped] })
  expect(hasUnbilledDevices(detail)).toBe(true)
})

it('does not flag a line whose only notes are grouped intervals', () => {
  const detail = joinLineNotes([grouped, groupedIntervalNote('tuya-3', '2026-07-10', '2026-07-12')])
  expect(parseLineNotes(detail).unbilled).toEqual([])
  expect(parseLineNotes(detail).grouped).toHaveLength(2)
  expect(hasUnbilledDevices(detail)).toBe(false)
})

it('treats a line without notes as clean and an unrecognized note as unbilled', () => {
  expect(joinLineNotes([])).toBeNull()
  expect(parseLineNotes(null)).toEqual({ unbilled: [], grouped: [] })
  expect(hasUnbilledDevices(null)).toBe(false)
  expect(hasUnbilledDevices('Lecturas incompletas: tuya-2')).toBe(true)
})
