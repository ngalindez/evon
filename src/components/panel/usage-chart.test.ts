import { expect, it } from 'vitest'
import { chartTicks, formatChartNumber } from './usage-chart'

it('shows decimals only when needed', () => {
  expect(formatChartNumber(50)).toBe('50')
  expect(formatChartNumber(0)).toBe('0')
  expect(formatChartNumber(50.25)).toBe('50,25')
  expect(formatChartNumber(0.125)).toBe('0,125')
  expect(formatChartNumber(50000)).toBe('50.000')
})

it('spaces date labels to fit without dropping the underlying bars', () => {
  expect(chartTicks(0, 800)).toEqual([])
  expect(chartTicks(1, 800)).toEqual([0])
  expect(chartTicks(30, 0)).toEqual([0])
  expect(chartTicks(30, 352)).toEqual([0, 8, 16, 24])
  expect(chartTicks(30, 1072)).toEqual([0, 3, 6, 9, 12, 15, 18, 21, 24, 27])
  expect(chartTicks(5, 1000)).toEqual([0, 1, 2, 3, 4])
})

it('keeps a fixed interval across viewport widths', () => {
  for (const width of [320, 480, 768, 1024, 1440]) {
    const ticks = chartTicks(30, width)
    const interval = ticks[1] - ticks[0]
    expect(ticks.slice(1).every((tick, index) => tick - ticks[index] === interval)).toBe(true)
  }
})
