import { getBuildingAdmin } from '@/infra/auth/session'
import { prisma } from '@/infra/db/client'
import { logger } from '@/infra/observability/logger'
import { buildPdfForPeriod } from '@/server/output'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const admin = await getBuildingAdmin()
  if (!admin) return NextResponse.json({ error: 'unauthorized' }, { status: 401 })
  const { id } = await ctx.params
  const period = await prisma.billingPeriod.findUnique({
    where: { id, building: { buildingAdminId: admin.id } },
    select: { status: true },
  })
  if (!period) return NextResponse.json({ error: 'not found' }, { status: 404 })
  if (!['approved', 'exported'].includes(period.status))
    return NextResponse.json(
      { error: 'Aprobá la liquidación antes de descargar el detalle.' },
      { status: 409 },
    )
  try {
    const pdf = await buildPdfForPeriod(id, admin.id)
    await prisma.billingPeriodEvent.create({ data: { periodId: id, kind: 'pdf_downloaded' } })
    return new NextResponse(Buffer.from(pdf.body), {
      status: 200,
      headers: {
        'Content-Type': 'application/pdf',
        'Content-Disposition': `attachment; filename="${pdf.filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    logger.error('period PDF generation failed', {
      periodId: id,
      error: err instanceof Error ? err.message : String(err),
    })
    return NextResponse.json({ error: 'No se pudo generar el PDF.' }, { status: 500 })
  }
}
