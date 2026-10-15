import { billingPeriodWindow } from '@/lib/billing-period'
import { type CheerioAPI, loadBuffer } from 'cheerio'
import { z } from 'zod'

export const ENRE_INDEX_URL =
  'https://www.enre.gov.ar/web/TARIFASD.nsf/todoscuadros?OpenView=&collapseview='
const classificationSchema = z.enum(['G1', 'G2', 'G3'])
const utilitySchema = z.enum(['EDENOR', 'EDESUR'])
const priceSchema = z
  .string()
  .regex(/^(?:\d+|\d{1,3}(?:,\d{3})+)\.\d{3}$/)
  .transform((value) => value.replaceAll(',', ''))
  .refine((value) => /[1-9]/.test(value) && value.split('.')[0].length <= 6)

export type Publication = { year: number; month: number; sourceUrl: string }

export function parsePublications($: CheerioAPI): Publication[] {
  const publications = new Map<string, Publication>()
  for (const link of $('a[href]').toArray()) {
    const match = $(link)
      .text()
      .trim()
      .match(/^Cuadro Tarifario del (\d{2})-(20\d{2})$/)
    if (!match) continue
    const month = Number(match[1])
    const year = Number(match[2])
    billingPeriodWindow(year, month)
    const url = new URL($(link).attr('href') ?? '', ENRE_INDEX_URL)
    if (
      url.origin !== new URL(ENRE_INDEX_URL).origin ||
      !/^\/web\/tarifasd\.nsf\/todoscuadros\/[a-f0-9]+$/i.test(url.pathname)
    )
      throw new Error('ENRE: invalid publication URL')
    const key = `${year}-${month}`
    if (publications.has(key)) throw new Error('ENRE: duplicate publication month')
    publications.set(key, { year, month, sourceUrl: url.href })
  }
  if (!publications.size) throw new Error('ENRE: no monthly publications found')
  return [...publications.values()]
}

export function parseRates($: CheerioAPI, publication: Publication) {
  const title = $('h4').first().text().trim()
  const period = title.match(/(\d{2})\/(\d{2})\.$/)
  if (
    !period ||
    Number(period[1]) !== publication.month ||
    2000 + Number(period[2]) !== publication.year
  )
    throw new Error('ENRE: publication month mismatch')
  const heading = $('h4').filter((_, node) => $(node).text().trim() === 'Tarifa 1 - G')
  if (heading.length !== 1) throw new Error('ENRE: missing Tarifa 1 - G section')
  const rows = heading.closest('.row').nextUntil('.row').filter('table').find('tr').toArray()
  const rates = []
  for (const classification of classificationSchema.options) {
    const headers = rows.filter(
      (row) => $(row).children('td, th').first().text().trim() === classification,
    )
    if (headers.length !== 1) throw new Error(`ENRE: missing or duplicate ${classification}`)
    const header = headers[0]
    const cells = $(header)
      .children('td, th')
      .toArray()
      .map((cell) => $(cell).text().trim())
    const utilities = z.tuple([utilitySchema, utilitySchema]).parse(cells.slice(2))
    if (new Set(utilities).size !== 2) throw new Error('ENRE: duplicate utility column')
    const variableRows = []
    for (const row of $(header).nextAll('tr').toArray()) {
      const values = $(row)
        .children('td, th')
        .toArray()
        .map((cell) => $(cell).text().trim())
      if (classificationSchema.safeParse(values[0]).success) break
      if (values[0]?.startsWith('Cargo Variable')) variableRows.push(values)
    }
    if (variableRows.length !== 1)
      throw new Error(`ENRE: missing or duplicate variable rate for ${classification}`)
    const values = variableRows[0]
    if (values.length !== 4 || values[1] !== '$/kWh')
      throw new Error('ENRE: invalid variable rate unit or columns')
    for (const [index, distribuidora] of utilities.entries()) {
      rates.push({
        distribuidora,
        classification,
        pricePerKwh: priceSchema.parse(values[index + 2]),
        effectiveFrom: billingPeriodWindow(publication.year, publication.month).from,
        sourceUrl: publication.sourceUrl,
      })
    }
  }
  return rates
}

export async function fetchEnrePage(url: string) {
  const response = await fetch(url, {
    cache: 'no-store',
    redirect: 'error',
    signal: AbortSignal.timeout(20_000),
  })
  if (!response.ok) throw new Error(`ENRE: HTTP ${response.status}`)
  return loadBuffer(Buffer.from(await response.arrayBuffer()))
}
