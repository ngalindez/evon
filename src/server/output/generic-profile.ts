import { money } from '@/lib/money'
import type { CsvProfile, ExportLine } from './csv-profile'

export const genericProfile: CsvProfile = {
  key: 'generic',
  columns: ['unidad', 'monto', 'kwh', 'fecha_inicio', 'fecha_fin'],
  toRow(line: ExportLine): string[] {
    return [line.unitRef, line.amount, money(line.kwh).toFixed(2), line.startDate, line.endDate]
  },
}
