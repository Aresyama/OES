import { checkRowLimits, IMPORT_LIMITS, ImportFileError, type ParsedWorkbook } from './sheet'

/** RFC 4180 CSV (comma, semicolon or tab separated). Cell text is never interpreted. */
export function parseCsv(bytes: Uint8Array, name = 'CSV file'): ParsedWorkbook {
  if (bytes.length > IMPORT_LIMITS.fileBytes) throw new ImportFileError('The file is larger than 5 MB.')
  let text = new TextDecoder('utf-8').decode(bytes)
  if (text.charCodeAt(0) === 0xfeff) text = text.slice(1)
  if (text.includes('\u0000')) throw new ImportFileError('This does not look like a text CSV file. Export the registrations as CSV or XLSX.')

  const firstLine = text.slice(0, text.search(/\r?\n|$/))
  const delimiter = [',', ';', '\t'].map((d) => [d, firstLine.split(d).length] as const).sort((a, b) => b[1] - a[1])[0][0]

  const rows: Array<{ number: number; cells: string[] }> = []
  let cells: string[] = []
  let cell = ''
  let quoted = false
  let line = 1
  let rowStart = 1
  const pushCell = () => {
    if (cell.length > IMPORT_LIMITS.cellLength) {
      throw new ImportFileError(`A cell on line ${rowStart} is longer than ${IMPORT_LIMITS.cellLength} characters.`)
    }
    cells.push(cell)
    cell = ''
  }
  const pushRow = () => {
    pushCell()
    rows.push({ number: rowStart, cells })
    cells = []
  }

  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (quoted) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i += 1
        } else quoted = false
      } else {
        if (ch === '\n') line += 1
        cell += ch
      }
      continue
    }
    if (ch === '"' && cell === '') quoted = true
    else if (ch === delimiter) pushCell()
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      pushRow()
      line += 1
      rowStart = line
    } else cell += ch
  }
  if (quoted) throw new ImportFileError('The CSV file has an unclosed quotation mark.')
  if (cell !== '' || cells.length) pushRow()

  const sheet = { name, rows }
  checkRowLimits(sheet)
  return { sheets: [sheet], hadFormulas: false }
}
