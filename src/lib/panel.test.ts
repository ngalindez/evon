import { describe, expect, it } from 'vitest'
import { buildingMonthState, monthPhase, selectedMonthKey, shiftMonthKey } from './panel'

const configured = { unitCount: 4, deviceCount: 4 }

describe('monthPhase', () => {
  const now = new Date('2026-11-02T12:00:00Z')

  it('separates the running month, the last closed month and older months', () => {
    expect(monthPhase('2026-11', now)).toBe('current')
    expect(monthPhase('2026-10', now)).toBe('last')
    expect(monthPhase('2026-09', now)).toBe('older')
  })

  it('crosses year boundaries', () => {
    expect(shiftMonthKey('2026-01', -1)).toBe('2025-12')
    expect(shiftMonthKey('2026-12', 1)).toBe('2027-01')
  })
})

describe('selectedMonthKey', () => {
  const now = new Date('2026-11-02T12:00:00Z')

  it('keeps reachable months', () => {
    expect(selectedMonthKey('2026-11', now)).toBe('2026-11')
    expect(selectedMonthKey('2026-08', now)).toBe('2026-08')
  })

  it('falls back to the last closed month for missing, invalid or future months', () => {
    expect(selectedMonthKey(undefined, now)).toBe('2026-10')
    expect(selectedMonthKey('2026-13', now)).toBe('2026-10')
    expect(selectedMonthKey(['2026-09'], now)).toBe('2026-10')
    expect(selectedMonthKey('2030-01', now)).toBe('2026-10')
  })
})

describe('buildingMonthState', () => {
  it('asks the admin to act only on what Evon cannot resolve alone', () => {
    const state = (status: 'failed' | 'pending_review' | 'processing' | 'approved' | 'exported') =>
      buildingMonthState({
        ...configured,
        phase: 'last',
        period: { status, isFull: true },
      })
    expect(state('failed')).toBe('failed')
    expect(state('pending_review')).toBe('review')
    expect(state('processing')).toBe('processing')
    expect(state('approved')).toBe('ready')
    expect(state('exported')).toBe('ready')
  })

  it('waits for the cron on the last month and offers a manual run on older ones', () => {
    expect(buildingMonthState({ ...configured, phase: 'last', period: null })).toBe('waiting')
    expect(buildingMonthState({ ...configured, phase: 'older', period: null })).toBe('calculate')
    expect(buildingMonthState({ ...configured, phase: 'current', period: null })).toBe('in_course')
  })

  it('does not count a partial liquidation as finishing a closed month', () => {
    const period = { status: 'approved', isFull: false } as const
    expect(buildingMonthState({ ...configured, phase: 'last', period })).toBe('waiting')
    expect(buildingMonthState({ ...configured, phase: 'older', period })).toBe('calculate')
    expect(buildingMonthState({ ...configured, phase: 'current', period })).toBe('ready')
  })

  it('flags missing setup, but never over a finished month', () => {
    const noDevices = { unitCount: 4, deviceCount: 0 }
    expect(buildingMonthState({ ...noDevices, phase: 'last', period: null })).toBe('setup')
    expect(
      buildingMonthState({
        ...noDevices,
        phase: 'older',
        period: { status: 'approved', isFull: true },
      }),
    ).toBe('ready')
  })
})
