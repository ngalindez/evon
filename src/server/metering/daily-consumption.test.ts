vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
  getBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
}))
import { money } from '@/lib/money'
import { vi } from 'vitest'
import { describe, expect, it } from 'vitest'

import { type CounterSample, computeDailyConsumption } from './index'

function sample(counterKwh: string, iso: string): CounterSample {
  return { counterKwh: money(counterKwh), readAt: new Date(iso) }
}

describe('computeDailyConsumption', () => {
  it('requires a closing-day reading even when every consumption date has a sample', () => {
    expect(() =>
      computeDailyConsumption(
        [sample('10', '2026-07-01T06:00:00Z'), sample('11', '2026-07-01T12:00:00Z')],
        { from: new Date('2026-07-01T03:00:00Z'), to: new Date('2026-07-02T03:00:00Z') },
      ),
    ).toThrow('Falta la lectura de cierre del 2026-07-02')
  })

  it('stops at the first closing-day sample', () => {
    const days = computeDailyConsumption(
      [
        sample('10', '2026-07-01T06:00:00Z'),
        sample('12', '2026-07-02T06:00:00Z'),
        sample('20', '2026-07-02T12:00:00Z'),
      ],
      { from: new Date('2026-07-01T03:00:00Z'), to: new Date('2026-07-02T03:00:00Z') },
    )
    expect(days.map((day) => day.kwh.toString())).toEqual(['2'])
    expect(days[0].counterEnd.toString()).toBe('12')
  })
  it('returns one counter delta for each Argentina calendar day in the period', () => {
    const days = computeDailyConsumption(
      [
        sample('10', '2026-07-01T06:00:00Z'),
        sample('12.5', '2026-07-02T06:00:00Z'),
        sample('15', '2026-07-03T06:00:00Z'),
      ],
      {
        from: new Date('2026-07-01T03:00:00Z'),
        to: new Date('2026-07-03T03:00:00Z'),
      },
    )

    expect(
      days.map((day) => ({
        date: day.date,
        kwh: day.kwh.toString(),
        counterStart: day.counterStart.toString(),
        counterEnd: day.counterEnd.toString(),
      })),
    ).toEqual([
      { date: '2026-07-01', kwh: '2.5', counterStart: '10', counterEnd: '12.5' },
      { date: '2026-07-02', kwh: '2.5', counterStart: '12.5', counterEnd: '15' },
    ])
  })

  it('groups the days around a missing daily sample into one interval', () => {
    const days = computeDailyConsumption(
      [
        sample('10', '2026-07-01T06:00:00Z'),
        sample('15', '2026-07-03T06:00:00Z'),
        sample('16', '2026-07-04T06:00:00Z'),
      ],
      {
        from: new Date('2026-07-01T03:00:00Z'),
        to: new Date('2026-07-04T03:00:00Z'),
      },
    )

    expect(
      days.map(({ date, throughDate, kwh }) => ({ date, throughDate, kwh: kwh.toString() })),
    ).toEqual([
      { date: '2026-07-01', throughDate: '2026-07-02', kwh: '5' },
      { date: '2026-07-03', throughDate: undefined, kwh: '1' },
    ])
  })

  it('requires the reading of the first day of the period', () => {
    expect(() =>
      computeDailyConsumption(
        [sample('10', '2026-07-02T06:00:00Z'), sample('15', '2026-07-03T06:00:00Z')],
        {
          from: new Date('2026-07-01T03:00:00Z'),
          to: new Date('2026-07-03T03:00:00Z'),
        },
      ),
    ).toThrow('Falta la lectura inicial del 2026-07-01')
  })

  it('rejects a counter reset because the lost consumption cannot be billed safely', () => {
    expect(() =>
      computeDailyConsumption(
        [sample('10', '2026-07-01T06:00:00Z'), sample('2', '2026-07-02T06:00:00Z')],
        {
          from: new Date('2026-07-01T03:00:00Z'),
          to: new Date('2026-07-02T03:00:00Z'),
        },
      ),
    ).toThrow('El contador retrocedió el 2026-07-01')
  })

  it('rounds once after summing multiple samples in a day', () => {
    const [day] = computeDailyConsumption(
      [
        sample('10', '2026-07-01T06:00:00Z'),
        sample('10.0006', '2026-07-01T12:00:00Z'),
        sample('10.0012', '2026-07-02T06:00:00Z'),
      ],
      {
        from: new Date('2026-07-01T03:00:00Z'),
        to: new Date('2026-07-02T03:00:00Z'),
      },
    )

    expect(day.kwh.toString()).toBe('0.001')
  })
})
