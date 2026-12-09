import { strFromU8, unzipSync } from 'fflate'
import { checkRowLimits, IMPORT_LIMITS, ImportFileError, type ParsedSheet, type ParsedWorkbook } from './sheet'

/**
 * Minimal, bounded XLSX reader (Office Open XML). Reads only the workbook,
 * relationships, shared strings and worksheet parts; checks uncompressed
 * sizes before inflating; returns stored cell values as text. Formulas,
 * macros, external links and embedded objects are never evaluated or opened.
 */

const ZIP = [0x50, 0x4b, 0x03, 0x04]
const OLE = [0xd0, 0xcf, 0x11, 0xe0]

function parseXml(text: string): Document {
  const doc = new DOMParser().parseFromString(text, 'application/xml')
  if (doc.getElementsByTagName('parsererror').length) throw new ImportFileError('The spreadsheet is damaged and could not be read.')
  return doc
}

const byTag = (node: Document | Element, tag: string) => Array.from(node.getElementsByTagName(tag))

function columnIndex(ref: string): number {
  const letters = /^[A-Z]+/.exec(ref)?.[0] ?? ''
  let n = 0
  for (const ch of letters) n = n * 26 + (ch.charCodeAt(0) - 64)
  return n - 1
}

const textOf = (el: Element) => byTag(el, 't').map((t) => t.textContent ?? '').join('')

function resolveTarget(target: string): string {
  const clean = target.replace(/^\/+/, '')
  return clean.startsWith('xl/') ? clean : `xl/${clean.replace(/^\.\//, '')}`
}

export function parseXlsx(bytes: Uint8Array): ParsedWorkbook {
  if (bytes.length > IMPORT_LIMITS.fileBytes) throw new ImportFileError('The file is larger than 5 MB.')
  if (OLE.every((b, i) => bytes[i] === b)) {
    throw new ImportFileError('This workbook is password-protected or in the older .xls format. Save it as an unprotected .xlsx or .csv file.')
  }
  if (!ZIP.every((b, i) => bytes[i] === b)) throw new ImportFileError('This is not a valid .xlsx file.')

  let expanded = 0
  let files: Record<string, Uint8Array>
  try {
    files = unzipSync(bytes, {
      filter: (file) => {
        const wanted =
          file.name === 'xl/workbook.xml' ||
          file.name === 'xl/_rels/workbook.xml.rels' ||
          file.name === 'xl/sharedStrings.xml' ||
          /^xl\/worksheets\/sheet\d+\.xml$/.test(file.name)
        if (!wanted) return false
        expanded += file.originalSize
        if (expanded > IMPORT_LIMITS.expandedBytes) {
          throw new ImportFileError('The spreadsheet expands to more than 25 MB of data. Remove unneeded sheets or columns.')
        }
        return true
      },
    })
  } catch (error) {
    if (error instanceof ImportFileError) throw error
    throw new ImportFileError('The spreadsheet is damaged or encrypted and could not be read.')
  }
  if (!files['xl/workbook.xml']) throw new ImportFileError('This is not a valid .xlsx workbook.')

  const workbook = parseXml(strFromU8(files['xl/workbook.xml']))
  const rels = files['xl/_rels/workbook.xml.rels'] ? parseXml(strFromU8(files['xl/_rels/workbook.xml.rels'])) : null
  const targets = new Map((rels ? byTag(rels, 'Relationship') : []).map((r) => [r.getAttribute('Id') ?? '', r.getAttribute('Target') ?? '']))
  const shared = files['xl/sharedStrings.xml'] ? byTag(parseXml(strFromU8(files['xl/sharedStrings.xml'])), 'si').map(textOf) : []

  const sheetEntries = byTag(workbook, 'sheet')
  if (sheetEntries.length > IMPORT_LIMITS.sheets) throw new ImportFileError('The workbook has too many sheets.')
  let hadFormulas = false

  const sheets: ParsedSheet[] = []
  sheetEntries.forEach((entry, index) => {
    const name = entry.getAttribute('name') ?? `Sheet ${index + 1}`
    const relId = entry.getAttribute('r:id') ?? entry.getAttributeNS('http://schemas.openxmlformats.org/officeDocument/2006/relationships', 'id') ?? ''
    const target = targets.get(relId)
    const path = target ? resolveTarget(target) : `xl/worksheets/sheet${index + 1}.xml`
    const data = files[path]
    if (!data) return
    const doc = parseXml(strFromU8(data))
    const rows: ParsedSheet['rows'] = []
    byTag(doc, 'row').forEach((rowEl, rowIndex) => {
      const number = Number(rowEl.getAttribute('r')) || rowIndex + 1
      const cells: string[] = []
      for (const c of byTag(rowEl, 'c')) {
        const col = c.getAttribute('r') ? columnIndex(c.getAttribute('r') ?? '') : cells.length
        if (col < 0 || col >= IMPORT_LIMITS.columns) {
          if ((c.textContent ?? '').trim()) {
            throw new ImportFileError(`The sheet has more than ${IMPORT_LIMITS.columns} columns. Remove unneeded columns and try again.`)
          }
          continue
        }
        if (byTag(c, 'f').length) hadFormulas = true
        const type = c.getAttribute('t')
        const v = byTag(c, 'v')[0]?.textContent ?? ''
        let value: string
        if (type === 's') value = shared[Number(v)] ?? ''
        else if (type === 'inlineStr') value = textOf(c)
        else if (type === 'b') value = v === '1' ? 'TRUE' : v === '0' ? 'FALSE' : v
        else if (type === 'e') value = ''
        else value = v
        if (value.length > IMPORT_LIMITS.cellLength) {
          throw new ImportFileError(`A cell in row ${number} is longer than ${IMPORT_LIMITS.cellLength} characters.`)
        }
        while (cells.length < col) cells.push('')
        cells[col] = value
      }
      rows.push({ number, cells })
    })
    const sheet = { name, rows }
    checkRowLimits(sheet)
    sheets.push(sheet)
  })
  if (sheets.length === 0) throw new ImportFileError('The workbook has no readable sheets.')
  return { sheets, hadFormulas }
}
