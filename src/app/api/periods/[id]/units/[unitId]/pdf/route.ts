import { getBuildingAdmin } from '@/infra/auth/session'
import { prisma } from '@/infra/db/client'
import { billingCoverage } from '@/lib/billing-period'
import { generateUnitPdf } from '@/server/output/pdf'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const paramsSchema = z.object({ id: z.string().cuid(), unitId: z.string().cuid() })

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string; unitId: string }> },
) {
  const admin = await getBuildingAdmin()
  if (!admin) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const parsed = paramsSchema.safeParse(await context.params)
  if (!parsed.success)
    return NextResponse.json({ error: 'Liquidación o unidad inválida.' }, { status: 400 })
  const { id: periodId, unitId } = parsed.data
  const line = await prisma.billingLine.findUnique({
    where: {
      periodId_unitId: { periodId, unitId },
      period: { building: { buildingAdminId: admin.id } },
      unit: { building: { buildingAdminId: admin.id } },
    },
    include: { unit: true, period: { include: { building: true } } },
  })
  if (!line)
    return NextResponse.json({ error: 'No se encontró el cargo de esta unidad.' }, { status: 404 })
  if (!['approved', 'exported'].includes(line.period.status))
    return NextResponse.json(
      { error: 'Aprobá la liquidación antes de descargar el detalle.' },
      { status: 409 },
    )
  const pdf = await generateUnitPdf({
    buildingName: line.period.building.name,
    unitLabel: line.unit.label,
    periodLabel: billingCoverage(line.period),
    kwh: line.kwh.toString(),
    amount: line.amount.toFixed(2),
  })
  await prisma.billingPeriodEvent.create({
    data: { periodId, unitId, kind: 'pdf_downloaded' },
  })
  return new NextResponse(Buffer.from(pdf), {
    headers: {
      'Content-Type': 'application/pdf',
      'Content-Disposition': `attachment; filename="detalle-${unitId}-${periodId}.pdf"`,
      'Cache-Control': 'no-store',
    },
  })
}
