import { ENRE_INDEX_URL, fetchEnrePage, parsePublications, parseRates } from '@/connectors/enre'
import { prisma } from '@/infra/db/client'
import { argentinaClock, billingPeriodWindow } from '@/lib/billing-period'

export async function syncTariffs(now = new Date()) {
  const local = argentinaClock(now)
  const current = billingPeriodWindow(local.getUTCFullYear(), local.getUTCMonth() + 1).from
  // October 2026 is the agreed first import month; earlier publications are excluded.
  const firstMonth = billingPeriodWindow(2026, 10).from
  const publications = parsePublications(await fetchEnrePage(ENRE_INDEX_URL))
    .filter(({ year, month }) => {
      const start = billingPeriodWindow(year, month).from
      return start >= firstMonth && start <= current
    })
    .sort((a, b) => a.year - b.year || a.month - b.month)
  let imported = 0
  for (const publication of publications) {
    const effectiveFrom = billingPeriodWindow(publication.year, publication.month).from
    const existing = await prisma.tariff.count({ where: { effectiveFrom } })
    if (existing === 6) continue
    if (existing !== 0) throw new Error('ENRE: incomplete stored month')
    const rates = parseRates(await fetchEnrePage(publication.sourceUrl), publication)
    const result = await prisma.tariff.createMany({ data: rates, skipDuplicates: true })
    imported += result.count
  }
  return { imported }
}
