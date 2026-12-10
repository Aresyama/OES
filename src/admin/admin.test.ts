import { strToU8, zipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { liveTables } from '../test/liveFixtures'
import type { ProgramData, SessionRow } from './api'
import { classifyAdminError, CONFLICT_MESSAGE } from './errors'
import { checkFile, sniffType } from './fileChecks'
import { fromFormValues, toFormValues, validateFields, type FieldDef } from './forms'
import { parseCsv } from './import/csv'
import { detectMapping, extractRows, mappingProblems, parseRegistrationTime } from './import/mapping'
import { ImportFileError } from './import/sheet'
import { parseXlsx } from './import/xlsx'
import { adminPath, sessionEditorPath } from './paths'
import { findScheduleConflicts, scheduleChange, scheduleChangeAnnouncement } from './schedule'
import { localInstant, resolveLocalTime, toLocalParts } from './zonedTime'

const tz = 'America/Los_Angeles'
const enc = (text: string) => new TextEncoder().encode(text)

/* Synthetic workbook shaped like the observed participant export (fictional people). */
function workbook(rows: string[][], { sheet = 'Event_Participants', formula = false } = {}): Uint8Array {
  const strings: string[] = []
  const index = (value: string) => {
    const i = strings.indexOf(value)
    return i >= 0 ? i : strings.push(value) - 1
  }
  const col = (i: number) => String.fromCharCode(65 + i)
  const sheetRows = rows
    .map(
      (cells, r) =>
        `<row r="${r + 1}">${cells
          .map((v, c) =>
            /^\d+(\.\d+)?$/.test(v)
              ? `<c r="${col(c)}${r + 1}">${formula ? '<f>1+1</f>' : ''}<v>${v}</v></c>`
              : `<c r="${col(c)}${r + 1}" t="s"><v>${index(v)}</v></c>`,
          )
          .join('')}</row>`,
    )
    .join('')
  const files = {
    '[Content_Types].xml': strToU8('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>'),
    'xl/workbook.xml': strToU8(
      `<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Summary" sheetId="1" r:id="rId1"/><sheet name="${sheet}" sheetId="2" r:id="rId2"/></sheets></workbook>`,
    ),
    'xl/_rels/workbook.xml.rels': strToU8(
      '<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
    ),
    'xl/worksheets/sheet1.xml': strToU8('<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData/></worksheet>'),
    'xl/worksheets/sheet2.xml': strToU8(`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>${sheetRows}</sheetData></worksheet>`),
    'xl/sharedStrings.xml': strToU8(
      `<sst xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main">${strings.map((s) => `<si><t>${s.replace(/&/g, '&amp;').replace(/</g, '&lt;')}</t></si>`).join('')}</sst>`,
    ),
  }
  return zipSync(files)
}

const participants = [
  ['Full Name', 'Email', 'Registration date/time', 'Phone', 'Status'],
  ['Avery Example', 'Avery.Example+oes@Example.TEST', '46000.5', '555-0100', 'Registered'],
  ['Blake Sample', 'blake@example.test', '10/1/2027 9:05 AM', '555-0101', 'Canceled'],
]

describe('registration file parsing', () => {
  it('reads the participant worksheet of an .xlsx file and never sends phone numbers', () => {
    const book = parseXlsx(workbook(participants))
    expect(book.sheets.map((s) => s.name)).toEqual(['Summary', 'Event_Participants'])
    const sheet = book.sheets[1]
    const mapping = detectMapping(sheet)!
    expect(mapping.roles).toEqual(['full_name', 'email', 'registered_at', 'ignore', 'status'])
    expect(mappingProblems(mapping)).toEqual([])
    const extracted = extractRows(sheet, mapping, { useRegisteredAt: true, timeZone: tz })
    expect(extracted.rows).toHaveLength(2)
    // Email is kept exactly as written: dots and plus suffixes are never removed.
    expect(extracted.rows[0]).toEqual({ row: 2, email: 'Avery.Example+oes@Example.TEST', full_name: 'Avery Example', status: 'Registered', registered_at: expect.any(String) })
    expect(Object.keys(extracted.rows[0]).sort()).toEqual(['email', 'full_name', 'registered_at', 'row', 'status'])
    expect(JSON.stringify(extracted.rows)).not.toContain('555-')
    expect(extracted.statuses).toEqual([
      { value: 'Registered', count: 1 },
      { value: 'Canceled', count: 1 },
    ])
  })

  it('reports formulas and rejects protected, legacy and non-spreadsheet files', () => {
    expect(parseXlsx(workbook(participants)).hadFormulas).toBe(false)
    expect(parseXlsx(workbook([['Email', 'Count'], ['a@example.test', '2']], { formula: true })).hadFormulas).toBe(true)
    expect(() => parseXlsx(new Uint8Array([0xd0, 0xcf, 0x11, 0xe0, 0, 0, 0, 0]))).toThrow(ImportFileError)
    expect(() => parseXlsx(enc('not a zip file'))).toThrow(ImportFileError)
  })

  it('parses CSV with quotes, a byte-order mark and semicolons', () => {
    const csv = parseCsv(enc('﻿Email;Full Name;Status\r\n"x@example.test";"Doe; Jane";Registered\r\n\r\n'), 'list.csv')
    const sheet = csv.sheets[0]
    expect(sheet.rows[0].cells).toEqual(['Email', 'Full Name', 'Status'])
    expect(sheet.rows[1].cells).toEqual(['x@example.test', 'Doe; Jane', 'Registered'])
  })

  it('requires an email column', () => {
    const mapping = detectMapping(parseCsv(enc('Name,Phone\nA,1\n')).sheets[0])!
    expect(mappingProblems(mapping)).toEqual(['Choose which column holds the registration email.'])
  })

  it('interprets registration times in the conference time zone', () => {
    expect(parseRegistrationTime('10/1/2027 9:05 AM', tz)).toBe('2027-10-01T16:05:00.000Z')
    expect(parseRegistrationTime('2027-10-01 21:30', tz)).toBe('2027-10-02T04:30:00.000Z')
    expect(parseRegistrationTime('13/45/2027', tz)).toBeNull()
    expect(parseRegistrationTime('soon', tz)).toBeNull()
  })
})

describe('conference time zone handling', () => {
  it('converts local times and detects daylight saving transitions', () => {
    expect(localInstant('2027-10-05', '09:30', tz)).toEqual({ iso: '2027-10-05T16:30:00.000Z' })
    expect(resolveLocalTime('2027-03-14', '02:30', tz).status).toBe('nonexistent')
    expect(resolveLocalTime('2027-11-07', '01:30', tz).status).toBe('ambiguous')
    expect('error' in localInstant('2027-11-07', '01:30', tz)).toBe(true)
    expect(toLocalParts('2027-10-05T16:30:00Z', tz)).toEqual({ date: '2027-10-05', time: '09:30' })
  })
})

const program = {
  sessions: liveTables.sessions as SessionRow[],
  links: liveTables.session_speakers,
  speakers: liveTables.speakers,
  rooms: liveTables.rooms,
  venues: liveTables.venues,
} as unknown as ProgramData

describe('schedule conflicts and change announcements', () => {
  const base = { id: null, start_at: '2027-10-05T17:00:00Z', end_at: '2027-10-05T18:00:00Z', room_id: 'room-1', schedule_status: 'scheduled', speakerIds: ['spk-1'] }

  it('warns about room and speaker overlaps but not adjacent or canceled sessions', () => {
    expect(findScheduleConflicts(base, program).map((c) => c.kind).sort()).toEqual(['room', 'speaker'])
    expect(findScheduleConflicts({ ...base, start_at: '2027-10-05T17:15:00Z' }, program)).toEqual([])
    expect(findScheduleConflicts({ ...base, schedule_status: 'canceled' }, program)).toEqual([])
    expect(findScheduleConflicts({ ...base, id: 'ses-1' }, program)).toEqual([])
  })

  it('drafts announcements only for confirmed changes to published sessions', () => {
    const before = program.sessions[0]
    const moved = { ...before, start_at: '2027-10-05T18:00:00Z', end_at: '2027-10-05T19:00:00Z' }
    expect(scheduleChange(before, moved)).toBe('time')
    expect(scheduleChange(before, { ...before, schedule_status: 'canceled' })).toBe('canceled')
    expect(scheduleChange({ ...before, status: 'draft' }, { ...moved, status: 'draft' })).toBeNull()
    const draft = scheduleChangeAnnouncement('time', moved, program, tz)
    expect(draft.message).toContain('Main Hall, Summit Conference Center')
    expect(draft.message).toContain('Previously downloaded calendar events will not automatically update.')
    expect(`${draft.title} ${draft.message}`).not.toMatch(/\[|\{|TBD/)
  })
})

describe('error classification', () => {
  it('maps database reasons to organizer messages', () => {
    expect(classifyAdminError({ code: '40001', hint: 'conflict', message: 'x' })).toMatchObject({ kind: 'conflict', message: CONFLICT_MESSAGE })
    expect(classifyAdminError({ code: '40001', hint: 'stale_preview', message: 'x' }).kind).toBe('stale-preview')
    expect(classifyAdminError({ code: '42501', message: 'permission denied' }).kind).toBe('denied')
    expect(classifyAdminError({ code: '23503', hint: 'session_was_published', message: 'x' }).message).toMatch(/Cancel it instead/)
    expect(classifyAdminError(new TypeError('Failed to fetch')).kind).toBe('network')
    expect(classifyAdminError({ code: 'XX000', message: 'internal relation "secret" failed' }).message).not.toContain('secret')
  })
})

describe('forms', () => {
  const fields: FieldDef[] = [
    { name: 'name', label: 'Name', kind: 'text', required: true, max: 5 },
    { name: 'url', label: 'Website', kind: 'url' },
    { name: 'color', label: 'Color', kind: 'color' },
    { name: 'order', label: 'Order', kind: 'integer', min: 0 },
    { name: 'featured', label: 'Featured', kind: 'checkbox' },
  ]
  it('validates, trims and converts values', () => {
    expect(validateFields(fields, { name: '', url: 'javascript:alert(1)', color: 'red', order: '-1', featured: false })).toEqual({
      name: 'This field is required.',
      url: 'Enter a web address starting with https:// or http://.',
      color: 'Enter a six-digit hex color, such as #1A2B3C.',
      order: 'Enter 0 or more.',
    })
    expect(fromFormValues(fields, { name: ' Ok ', url: '', color: '#abcdef', order: '3', featured: true })).toEqual({
      name: 'Ok',
      url: null,
      color: '#ABCDEF',
      order: 3,
      featured: true,
    })
    expect(toFormValues(fields, { name: 'A', url: null, color: null, order: 2, featured: true })).toEqual({ name: 'A', url: '', color: '', order: '2', featured: true })
  })
})

describe('file checks', () => {
  it('identifies types by content, not by name', async () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0])
    expect(sniffType(png)).toBe('image/png')
    expect(sniffType(enc('%PDF-1.7'))).toBe('application/pdf')
    expect(sniffType(enc('<svg xmlns="http://www.w3.org/2000/svg"/>'))).toBeNull()
    const svg = new File(['<svg/>'], 'logo.png', { type: 'image/png' })
    expect((await checkFile(svg, 'conference_logo', async () => ({ width: 1, height: 1 }))).ok).toBe(false)
    const fakePdf = new File(['hello'], 'program.pdf', { type: 'application/pdf' })
    expect((await checkFile(fakePdf, 'document', async () => null)).ok).toBe(false)
  })
})

describe('admin paths', () => {
  it('builds conference-scoped administration links', () => {
    expect(adminPath('oes2027')).toBe('/admin/c/oes2027')
    expect(adminPath('oes2027', 'importRegistrations')).toBe('/admin/c/oes2027/attendees/import')
    expect(sessionEditorPath('oes2027', 'new')).toBe('/admin/c/oes2027/schedule/new')
  })
})

describe('brand color contrast (Phase 014)', () => {
  const fields: FieldDef[] = [{ name: 'primary_color', label: 'Primary', kind: 'color', contrast: { against: '#FFFFFF', min: 4.5, message: 'too light' } }]
  it('accepts the OES palette primary and rejects colors too light for white text', async () => {
    const { contrastRatio } = await import('./validation')
    expect(contrastRatio('#2E5445', '#FFFFFF')).toBeGreaterThan(8)
    expect(validateFields(fields, { primary_color: '#2E5445' })).toEqual({})
    expect(validateFields(fields, { primary_color: '#81BDA9' })).toEqual({ primary_color: 'too light' })
    expect(validateFields(fields, { primary_color: '#4C8363' })).toEqual({ primary_color: 'too light' })
  })
})

describe('service outages (Phase 014)', () => {
  it('reports server errors as temporarily unavailable, not as a rejected change', () => {
    const outage = classifyAdminError({ message: 'Service Unavailable', code: '', status: 503 })
    expect(outage.kind).toBe('unavailable')
    expect(outage.message).toContain('Conference services are temporarily unavailable. Please try again shortly.')
    expect(classifyAdminError({ message: 'Failed to fetch', name: 'TypeError' }).kind).toBe('network')
    expect(classifyAdminError({ message: 'permission denied', code: '42501', status: 403 }).kind).toBe('denied')
  })
})
