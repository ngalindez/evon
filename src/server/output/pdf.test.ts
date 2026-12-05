import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'

import { generatePeriodPdf } from './pdf'

describe('generatePeriodPdf', () => {
  it('renders one page per unit', async () => {
    const bytes = await generatePeriodPdf({
      buildingName: 'Torres del Río',
      periodLabel: 'Julio 2026',
      units: [
        { unitLabel: 'Cochera 12', kwh: '123.456', amount: '9876.54' },
        { unitLabel: 'Cochera 13', kwh: '0', amount: '0' },
      ],
    })

    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(2)
  })
})
