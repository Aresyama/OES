/** A parsed spreadsheet: every cell is plain, untrusted text. */
export interface ParsedSheet {
  name: string
  /** Rows as found in the file, with their 1-based row numbers in the source. */
  rows: Array<{ number: number; cells: string[] }>
}

export interface ParsedWorkbook {
  sheets: ParsedSheet[]
  /** Formula cells were read as their stored results; nothing was calculated. */
  hadFormulas: boolean
}

export const IMPORT_LIMITS = {
  fileBytes: 5 * 1024 * 1024,
  expandedBytes: 25 * 1024 * 1024,
  dataRows: 5000,
  columns: 30,
  sheets: 50,
  cellLength: 1000,
} as const

export class ImportFileError extends Error {
  constructor(message: string) {
    super(message)
    this.name = 'ImportFileError'
  }
}

export const isBlankRow = (cells: readonly string[]) => cells.every((c) => c.trim() === '')

export function checkRowLimits(sheet: ParsedSheet) {
  const nonEmpty = sheet.rows.filter((r) => !isBlankRow(r.cells))
  if (nonEmpty.length - 1 > IMPORT_LIMITS.dataRows) {
    throw new ImportFileError(`The sheet has more than ${IMPORT_LIMITS.dataRows.toLocaleString('en-US')} data rows. Split the file and import each part.`)
  }
  if (sheet.rows.some((r) => r.cells.length > IMPORT_LIMITS.columns)) {
    throw new ImportFileError(`The sheet has more than ${IMPORT_LIMITS.columns} columns. Remove unneeded columns and try again.`)
  }
}
