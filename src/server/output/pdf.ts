import { money } from '@/lib/money'
import { PDFDocument, StandardFonts, rgb } from 'pdf-lib'

export interface PeriodPdfInput {
  buildingName: string
  periodLabel: string
  units: { unitLabel: string; kwh: string; amount: string }[]
}

export async function generatePeriodPdf(input: PeriodPdfInput): Promise<Uint8Array> {
  const pdf = await PDFDocument.create()
  const regular = await pdf.embedFont(StandardFonts.Helvetica)
  const bold = await pdf.embedFont(StandardFonts.HelveticaBold)
  const dark = rgb(0.08, 0.11, 0.16)
  const muted = rgb(0.36, 0.4, 0.47)

  for (const unit of input.units) {
    const page = pdf.addPage([595, 842])
    page.drawText('EVON', { x: 48, y: 780, size: 12, font: bold, color: rgb(0.2, 0.55, 0.3) })
    page.drawText('Detalle de consumo eléctrico', {
      x: 48,
      y: 742,
      size: 24,
      font: bold,
      color: dark,
    })
    page.drawText(input.buildingName, { x: 48, y: 706, size: 14, font: regular, color: muted })

    const rows = [
      ['Unidad', unit.unitLabel],
      ['Período', input.periodLabel],
      ['Consumo', `${money(unit.kwh).toFixed(2)} kWh`],
      ['Total', `$ ${money(unit.amount).toFixed(2)}`],
    ]
    rows.forEach(([label, value], index) => {
      const y = 640 - index * 58
      page.drawText(label, { x: 48, y, size: 11, font: regular, color: muted })
      page.drawText(value, { x: 190, y, size: 15, font: bold, color: dark })
    })
  }

  return pdf.save()
}
