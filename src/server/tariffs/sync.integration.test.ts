import { readFileSync } from 'node:fs'
import { ENRE_INDEX_URL } from '@/connectors/enre'
import { prisma } from '@/infra/db/client'
import { load } from 'cheerio'
import { afterAll, describe, expect, it, vi } from 'vitest'
import { syncTariffs } from './sync'

const fetchPage = vi.hoisted(() => vi.fn())
vi.mock('@/connectors/enre', async (original) => ({
  ...(await original<typeof import('@/connectors/enre')>()),
  fetchEnrePage: fetchPage,
}))
const databaseUrl = process.env.TEST_DATABASE_URL
const enabled =
  databaseUrl != null &&
  process.env.DATABASE_URL === databaseUrl &&
  new URL(databaseUrl).hostname === '127.0.0.1'
const sourceUrl = 'https://www.enre.gov.ar/web/tarifasd.nsf/todoscuadros/abc?opendocument'
const html = readFileSync(
  new URL('../../connectors/enre/fixtures/october-2026.html', import.meta.url),
  'utf8',
)

afterAll(async () => {
  if (!enabled) return
  await prisma.tariff.deleteMany({ where: { sourceUrl } })
  await prisma.$disconnect()
})

describe.runIf(enabled)('monthly tariff import against PostgreSQL', () => {
  it('imports one complete month under concurrent runs and preserves it on rerun', async () => {
    fetchPage.mockImplementation(async (url) =>
      url === ENRE_INDEX_URL
        ? load(`<a href="${sourceUrl}">Cuadro Tarifario del 10-2026</a>`)
        : load(html),
    )
    const now = new Date('2026-10-15T12:00:00Z')
    const results = await Promise.all([syncTariffs(now), syncTariffs(now)])
    expect(results.reduce((total, result) => total + result.imported, 0)).toBe(6)
    const stored = await prisma.tariff.findMany({ where: { sourceUrl }, orderBy: { id: 'asc' } })
    expect(stored).toHaveLength(6)
    fetchPage.mockImplementation(async (url) =>
      url === ENRE_INDEX_URL
        ? load(`<a href="${sourceUrl}">Cuadro Tarifario del 10-2026</a>`)
        : load(html.replace('272.557', '999.999')),
    )
    expect(await syncTariffs(now)).toEqual({ imported: 0 })
    expect(await prisma.tariff.findMany({ where: { sourceUrl }, orderBy: { id: 'asc' } })).toEqual(
      stored,
    )
  })
})
