import { expect, it } from 'vitest'
import { generateCsv } from './csv'
import { genericProfile } from './generic-profile'

it('exports the Spanish columns with exact decimals and escaped unit references', () => {
  expect(
    generateCsv(
      [
        {
          unitRef: '4, "B"',
          amount: '5041.20',
          kwh: '60.125',
          startDate: '2026-09-01',
          endDate: '2026-09-06',
        },
        { unitRef: 'PB', amount: '0', kwh: '0', startDate: '2026-09-01', endDate: '2026-09-06' },
      ],
      genericProfile,
    ),
  ).toBe(
    'unidad,monto,kwh,fecha_inicio,fecha_fin\n"4, ""B""",5041.20,60.13,2026-09-01,2026-09-06\nPB,0,0.00,2026-09-01,2026-09-06',
  )
})
