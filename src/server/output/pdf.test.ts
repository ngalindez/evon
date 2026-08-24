import { PDFDocument } from 'pdf-lib'
import { describe, expect, it } from 'vitest'

import { generateUnitPdf } from './pdf'

describe('generateUnitPdf', () => {
  it('renders a valid one-page unit statement', async () => {
    const bytes = await generateUnitPdf({
      buildingName: 'Torres del Río',
      unitLabel: 'Cochera 12',
      periodLabel: 'Julio 2026',
      kwh: '123.456',
      amount: '9876.54',
    })

    expect(bytes.length).toBeGreaterThan(500)
    expect((await PDFDocument.load(bytes)).getPageCount()).toBe(1)
  })
})
