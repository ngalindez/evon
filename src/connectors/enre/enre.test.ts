import { readFileSync } from 'node:fs'
import { load } from 'cheerio'
import { describe, expect, it } from 'vitest'
import { parsePublications, parseRates } from './index'

const html = readFileSync(new URL('./fixtures/october-2026.html', import.meta.url), 'utf8')
const publication = {
  year: 2026,
  month: 10,
  sourceUrl:
    'https://www.enre.gov.ar/web/tarifasd.nsf/todoscuadros/937BAA27CA170F3503258E820069D790?opendocument',
}

describe('ENRE publication parser', () => {
  it('reads all six variable rates from the published HTML, ignoring fixed charges', () => {
    const rates = parseRates(load(html), publication)
    expect(
      rates.map(({ distribuidora, classification, pricePerKwh }) => [
        distribuidora,
        classification,
        pricePerKwh,
      ]),
    ).toEqual([
      ['EDENOR', 'G1', '272.557'],
      ['EDESUR', 'G1', '252.856'],
      ['EDENOR', 'G2', '298.796'],
      ['EDESUR', 'G2', '277.318'],
      ['EDENOR', 'G3', '301.653'],
      ['EDESUR', 'G3', '284.307'],
    ])
    expect(
      rates.every((rate) => rate.effectiveFrom.toISOString() === '2026-10-01T03:00:00.000Z'),
    ).toBe(true)
  })

  it('uses header names even when ENRE reverses the utility columns', () => {
    const swapped = html
      .replaceAll('EDENOR', 'TEMP')
      .replaceAll('EDESUR', 'EDENOR')
      .replaceAll('TEMP', 'EDESUR')
    expect(parseRates(load(swapped), publication)[0]).toMatchObject({
      distribuidora: 'EDESUR',
      pricePerKwh: '272.557',
    })
  })

  it.each([
    ['10/26.', '09/26.'],
    ['G2', 'G4'],
    ['$/kWh', '$/MWh'],
    ['272.557', '272,557'],
    ['272.557', ''],
    ['272.557', '0.000'],
    ['EDESUR', 'EDENOR'],
  ])('rejects malformed data: %s -> %s', (from, to) => {
    expect(() => parseRates(load(html.replace(from, to)), publication)).toThrow()
  })

  it('handles grouping separators and nested text without floating point conversion', () => {
    expect(
      parseRates(load(html.replace('272.557', '<b>1,272.557</b>')), publication)[0].pricePerKwh,
    ).toBe('1272.557')
  })

  it('normalizes ENRE backslash links and rejects external publication URLs', () => {
    const link =
      '<a href="/web\\tarifasd.nsf/todoscuadros/abc?opendocument">Cuadro Tarifario del 10-2026</a>'
    expect(parsePublications(load(link))).toEqual([
      {
        year: 2026,
        month: 10,
        sourceUrl: 'https://www.enre.gov.ar/web/tarifasd.nsf/todoscuadros/abc?opendocument',
      },
    ])
    expect(() =>
      parsePublications(load(link.replace('/web\\', 'https://evil.test/web/'))),
    ).toThrow()
    expect(() => parsePublications(load('<p>Unavailable</p>'))).toThrow()
    expect(() => parsePublications(load(link + link))).toThrow()
  })
})
