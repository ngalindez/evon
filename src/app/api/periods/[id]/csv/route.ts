import { logger } from '@/infra/observability/logger'
import { buildCsvForPeriod } from '@/server/output'
import { NextResponse } from 'next/server'

export const dynamic = 'force-dynamic'

export async function GET(
  _request: Request,
  ctx: { params: Promise<{ id: string }> },
): Promise<NextResponse> {
  const { id } = await ctx.params
  try {
    const csv = await buildCsvForPeriod(id)
    return new NextResponse(csv.body, {
      status: 200,
      headers: {
        'Content-Type': 'text/csv; charset=utf-8',
        'Content-Disposition': `attachment; filename="${csv.filename}"`,
        'Cache-Control': 'no-store',
      },
    })
  } catch (err) {
    logger.error('period CSV generation failed', {
      periodId: id,
      error: err instanceof Error ? err.message : String(err),
    })
    return NextResponse.json({ error: 'No se pudo generar el CSV.' }, { status: 500 })
  }
}
