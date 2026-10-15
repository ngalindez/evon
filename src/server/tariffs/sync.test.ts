import { readFileSync } from 'node:fs'
import { ENRE_INDEX_URL } from '@/connectors/enre'
import { load } from 'cheerio'
import { beforeEach, expect, it, vi } from 'vitest'
import { syncTariffs } from './sync'

const db = vi.hoisted(() => ({ count: vi.fn(), createMany: vi.fn() }))
vi.mock('@/infra/db/client', () => ({ prisma: { tariff: db } }))
const html = readFileSync(
  new URL('../../connectors/enre/fixtures/october-2026.html', import.meta.url),
  'utf8',
)
const index = load(
  [9, 10, 11]
    .map(
      (month) =>
        `<a href="/web/tarifasd.nsf/todoscuadros/${month}?opendocument">Cuadro Tarifario del ${String(month).padStart(2, '0')}-2026</a>`,
    )
    .join(''),
)
const fetchPage = vi.hoisted(() => vi.fn())
vi.mock('@/connectors/enre', async (original) => ({
  ...(await original<typeof import('@/connectors/enre')>()),
  fetchEnrePage: fetchPage,
}))

beforeEach(() => {
  vi.resetAllMocks()
  fetchPage.mockImplementation(async (url) => (url === ENRE_INDEX_URL ? index : load(html)))
  db.count.mockResolvedValue(0)
  db.createMany.mockResolvedValue({ count: 6 })
})

it('imports current month only at launch, with all six rates in one atomic insert', async () => {
  expect(await syncTariffs(new Date('2026-10-15T12:00:00Z'))).toEqual({ imported: 6 })
  expect(fetchPage).toHaveBeenCalledTimes(2)
  expect(db.createMany).toHaveBeenCalledWith({
    data: expect.arrayContaining([
      expect.objectContaining({ classification: 'G1', distribuidora: 'EDENOR' }),
    ]),
    skipDuplicates: true,
  })
  expect(db.createMany.mock.calls[0][0].data).toHaveLength(6)
})

it('does not refetch or revise a previously imported month', async () => {
  db.count.mockResolvedValue(6)
  expect(await syncTariffs(new Date('2026-10-15T12:00:00Z'))).toEqual({ imported: 0 })
  expect(fetchPage).toHaveBeenCalledTimes(1)
  expect(db.createMany).not.toHaveBeenCalled()
})

it('imports a missed October publication after November starts, without historical September', async () => {
  fetchPage.mockImplementation(async (url) =>
    url === ENRE_INDEX_URL
      ? index
      : load(url.includes('/11?') ? html.replace('10/26.', '11/26.') : html),
  )
  expect(await syncTariffs(new Date('2026-11-02T12:00:00Z'))).toEqual({ imported: 12 })
  expect(db.createMany).toHaveBeenCalledTimes(2)
})

it('uses the Argentina month at UTC rollover', async () => {
  expect(await syncTariffs(new Date('2026-10-01T01:00:00Z'))).toEqual({ imported: 0 })
  expect(db.createMany).not.toHaveBeenCalled()
})

it('rejects incomplete stored months instead of mixing publication revisions', async () => {
  db.count.mockResolvedValue(3)
  await expect(syncTariffs(new Date('2026-10-15T12:00:00Z'))).rejects.toThrow(
    'incomplete stored month',
  )
  expect(db.createMany).not.toHaveBeenCalled()
})

it('does not persist any rates when one value is missing', async () => {
  fetchPage.mockImplementation(async (url) =>
    url === ENRE_INDEX_URL ? index : load(html.replace('284.307', '')),
  )
  await expect(syncTariffs(new Date('2026-10-15T12:00:00Z'))).rejects.toThrow()
  expect(db.createMany).not.toHaveBeenCalled()
})
