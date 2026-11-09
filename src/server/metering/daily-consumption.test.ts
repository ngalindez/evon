vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
  getBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
}))
import { money } from '@/lib/money'
import { vi } from 'vitest'
import { describe, expect, it } from 'vitest'

import { type CounterSample, computeDailyConsumption, daysWithoutSample } from './index'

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

  it('bills across a missing daily sample, booking it on the next day with a reading', () => {
    const days = computeDailyConsumption(
      [
        sample('10', '2026-07-01T06:00:00Z'),
        sample('15', '2026-07-03T06:00:00Z'),
        sample('16', '2026-07-04T06:00:00Z'),
      ],
      { from: new Date('2026-07-01T03:00:00Z'), to: new Date('2026-07-04T03:00:00Z') },
    )
    expect(
      days.map((day) => ({
        date: day.date,
        kwh: day.kwh.toString(),
        counterStart: day.counterStart.toString(),
        counterEnd: day.counterEnd.toString(),
        sampled: day.sampled,
      })),
    ).toEqual([
      { date: '2026-07-01', kwh: '5', counterStart: '10', counterEnd: '15', sampled: true },
      { date: '2026-07-02', kwh: '0', counterStart: '15', counterEnd: '15', sampled: false },
      { date: '2026-07-03', kwh: '1', counterStart: '15', counterEnd: '16', sampled: true },
    ])
  })

  it('starts a device installed mid-period at its first reading', () => {
    const days = computeDailyConsumption(
      [sample('0', '2026-07-02T15:00:00Z'), sample('4', '2026-07-04T06:00:00Z')],
      { from: new Date('2026-07-01T03:00:00Z'), to: new Date('2026-07-04T03:00:00Z') },
    )
    expect(days.map((day) => [day.date, day.kwh.toString(), day.sampled])).toEqual([
      ['2026-07-01', '0', false],
      ['2026-07-02', '4', true],
      ['2026-07-03', '0', false],
    ])
  })

  it('rejects a period whose only reading is the closing one', () => {
    expect(() =>
      computeDailyConsumption([sample('10', '2026-07-03T06:00:00Z')], {
        from: new Date('2026-07-01T03:00:00Z'),
        to: new Date('2026-07-03T03:00:00Z'),
      }),
    ).toThrow('No hay lecturas dentro del período')
  })

  it('still rejects a counter that goes backwards across a gap', () => {
    expect(() =>
      computeDailyConsumption(
        [sample('10', '2026-07-01T06:00:00Z'), sample('9', '2026-07-03T06:00:00Z')],
        { from: new Date('2026-07-01T03:00:00Z'), to: new Date('2026-07-03T03:00:00Z') },
      ),
    ).toThrow('El contador retrocedió el 2026-07-01')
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

describe('daysWithoutSample', () => {
  it('lists the past Argentina days without a reading, oldest first', () => {
    const now = new Date('2026-11-09T15:00:00Z')
    const readAts = [
      new Date('2026-11-06T06:00:00Z'),
      new Date('2026-11-08T06:00:00Z'),
      new Date('2026-11-09T06:00:00Z'),
    ]
    expect(daysWithoutSample(readAts, 4, now)).toEqual(['2026-11-05', '2026-11-07'])
  })
})
