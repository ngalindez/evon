vi.mock('@/infra/auth/session', () => ({
  requireBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
  getBuildingAdmin: vi.fn(async () => ({ id: 'admin-a' })),
}))
import { money } from '@/lib/money'
import { expect, it, vi } from 'vitest'
import { GET } from './route'

const findUnique = vi.hoisted(() => vi.fn())
const createEvent = vi.hoisted(() => vi.fn())
vi.mock('@/infra/db/client', () => ({
  prisma: { billingLine: { findUnique }, billingPeriodEvent: { create: createEvent } },
}))
const id = 'cmuq4mt8y00p97mccec6d3j34'
const unitId = 'cmuq4mt8g00lb7mcccvj4rdx5'
const context = { params: Promise.resolve({ id, unitId }) }

it('only downloads the requested unit in an approved period', async () => {
  findUnique.mockResolvedValueOnce(null)
  expect((await GET(new Request('http://localhost'), context)).status).toBe(404)
  expect(findUnique).toHaveBeenCalledWith(
    expect.objectContaining({
      where: {
        periodId_unitId: { periodId: id, unitId },
        period: { building: { buildingAdminId: 'admin-a' } },
        unit: { building: { buildingAdminId: 'admin-a' } },
      },
    }),
  )
  findUnique.mockResolvedValueOnce({ period: { status: 'pending_review' } })
  expect((await GET(new Request('http://localhost'), context)).status).toBe(409)
  expect(createEvent).not.toHaveBeenCalled()
  findUnique.mockResolvedValueOnce({
    unit: { label: '1 A' },
    kwh: money('1.234'),
    amount: money('12.34'),
    period: {
      status: 'approved',
      building: { name: 'Consorcio' },
      periodStart: new Date('2026-09-01T03:00:00Z'),
      periodEnd: new Date('2026-10-01T03:00:00Z'),
    },
  })
  const response = await GET(new Request('http://localhost'), context)
  expect(response.headers.get('Content-Type')).toBe('application/pdf')
  expect((await response.text()).startsWith('%PDF')).toBe(true)
  expect(createEvent).toHaveBeenCalledWith({
    data: { periodId: id, unitId, kind: 'pdf_downloaded' },
  })
})
