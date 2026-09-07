export interface ExportLine {
  unitRef: string
  amount: string
  kwh: string
  startDate: string
  endDate: string
}

/**
 * An Export profile: the CSV layout for one expensas software.
 *
 * `columns` is the header row; `toRow` maps one ExportLine to that profile's cell order.
 * The MVP ships only the generic profile.
 */
export interface CsvProfile {
  key: string
  columns: string[]
  toRow(line: ExportLine): string[]
}
