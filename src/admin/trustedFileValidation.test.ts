import { deflateSync } from 'node:zlib'
import { describe, expect, it } from 'vitest'
import {
  DOCUMENT_LIMIT_BYTES,
  PDF_INFLATE_BUDGET,
  validateFileBytes,
  type AssetKind,
} from '../../supabase/functions/validate-conference-asset/fileValidation'

// Synthetic fixtures built in memory: valid files and deliberately malformed or misleading ones.
const enc = new TextEncoder()
const concat = (...parts: Uint8Array[]) => {
  const out = new Uint8Array(parts.reduce((n, p) => n + p.length, 0))
  let o = 0
  for (const p of parts) {
    out.set(p, o)
    o += p.length
  }
  return out
}
const u32 = (n: number) => new Uint8Array([(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255])
const u32le = (n: number) => new Uint8Array([n & 255, (n >>> 8) & 255, (n >>> 16) & 255, (n >>> 24) & 255])

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
  return c >>> 0
})
const crc = (b: Uint8Array) => {
  let c = 0xffffffff
  for (const x of b) c = crcTable[(c ^ x) & 255] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}
const chunk = (type: string, data: Uint8Array) => {
  const body = concat(enc.encode(type), data)
  return concat(u32(data.length), body, u32(crc(body)))
}

function png(width = 4, height = 3, extra: Uint8Array[] = []) {
  const ihdr = concat(u32(width), u32(height), new Uint8Array([8, 2, 0, 0, 0]))
  const raw = new Uint8Array(height * (1 + width * 3))
  return concat(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), ...extra, chunk('IDAT', deflateSync(raw)), chunk('IEND', new Uint8Array()))
}

function jpeg(width = 64, height = 48, end = true) {
  const sof = new Uint8Array([0xff, 0xc0, 0, 11, 8, height >> 8, height & 255, width >> 8, width & 255, 1, 1, 0x11, 0])
  const sos = new Uint8Array([0xff, 0xda, 0, 8, 1, 1, 0, 0, 63, 0])
  const data = new Uint8Array([0x12, 0xff, 0x00, 0x34, 0xff, 0xd0, 0x56])
  return concat(new Uint8Array([0xff, 0xd8]), new Uint8Array([0xff, 0xe0, 0, 4, 0, 0]), sof, sos, data, end ? new Uint8Array([0xff, 0xd9]) : new Uint8Array())
}

function webp(width = 10, height = 20, sizeDelta = 0) {
  const bits = ((width - 1) & 0x3fff) | (((height - 1) & 0x3fff) << 14)
  const vp8l = concat(new Uint8Array([0x2f]), u32le(bits), new Uint8Array([0, 0, 0]))
  const body = concat(enc.encode('WEBP'), enc.encode('VP8L'), u32le(vp8l.length), vp8l)
  return concat(enc.encode('RIFF'), u32le(body.length + sizeDelta), body)
}

function pdf(objects: string[] = ['<< /Type /Catalog /Pages 2 0 R >>', '<< /Type /Pages /Kids [] /Count 0 >>'], streams: Uint8Array[] = []) {
  const parts: Uint8Array[] = [enc.encode('%PDF-1.7\n%\xe2\xe3\n')]
  objects.forEach((o, i) => parts.push(enc.encode(`${i + 1} 0 obj\n${o}\nendobj\n`)))
  streams.forEach((s) => parts.push(s))
  parts.push(enc.encode('xref\n0 1\n0000000000 65535 f \ntrailer\n<< /Size 1 /Root 1 0 R >>\nstartxref\n0\n%%EOF\n'))
  return concat(...parts)
}
const objStm = (dictionary: string, payload: Uint8Array, n = 9) =>
  concat(enc.encode(`${n} 0 obj\n<< /Type /ObjStm /N 1 /First 4 /Filter /FlateDecode /Length ${payload.length} ${dictionary}>>\nstream\n`), payload, enc.encode('\nendstream\nendobj\n'))

const check = (bytes: Uint8Array, kind: AssetKind, mimeType: string) => validateFileBytes(bytes, { kind, mimeType, byteSize: bytes.length })

describe('trusted file validation (server)', () => {
  it('accepts well-formed PNG, JPEG, WebP and PDF files and reports verified dimensions and a hash', async () => {
    expect(await check(png(4, 3), 'speaker_photo', 'image/png')).toMatchObject({ ok: true, width: 4, height: 3, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) })
    expect(await check(jpeg(64, 48), 'conference_logo', 'image/jpeg')).toMatchObject({ ok: true, width: 64, height: 48 })
    expect(await check(webp(10, 20), 'sponsor_logo', 'image/webp')).toMatchObject({ ok: true, width: 10, height: 20 })
    expect(await check(pdf(), 'document', 'application/pdf')).toMatchObject({ ok: true, width: null, height: null })
    const benign = deflateSync(enc.encode('3 0 << /Type /Page /Annots [ << /S /URI /URI (https://example.org) >> ] >>'))
    expect(await check(pdf(undefined, [objStm('', benign)]), 'document', 'application/pdf')).toMatchObject({ ok: true })
  })

  it('accepts JPEG data appended after the end marker (common on phones)', async () => {
    expect(await check(concat(jpeg(), enc.encode('trailer')), 'speaker_photo', 'image/jpeg')).toMatchObject({ ok: true })
  })

  it('rejects misleading types: declared type, file kind and signature must all agree', async () => {
    expect(await check(png(), 'speaker_photo', 'image/jpeg')).toEqual({ ok: false, reason: 'signature_mismatch' })
    expect(await check(pdf(), 'speaker_photo', 'application/pdf')).toEqual({ ok: false, reason: 'kind_mismatch' })
    expect(await check(png(), 'document', 'image/png')).toEqual({ ok: false, reason: 'kind_mismatch' })
    expect(await check(enc.encode('<html><script>alert(1)</script></html>'), 'document', 'application/pdf')).toEqual({ ok: false, reason: 'signature_mismatch' })
    expect(await check(enc.encode('MZ\x90\x00 executable'), 'speaker_photo', 'image/png')).toEqual({ ok: false, reason: 'signature_mismatch' })
    expect(await check(enc.encode('<svg xmlns="http://www.w3.org/2000/svg"/>'), 'conference_logo', 'image/png')).toEqual({ ok: false, reason: 'signature_mismatch' })
  })

  it('rejects size problems before parsing', async () => {
    expect(await check(new Uint8Array(), 'speaker_photo', 'image/png')).toEqual({ ok: false, reason: 'empty_file' })
    const bytes = png()
    expect(await validateFileBytes(bytes, { kind: 'speaker_photo', mimeType: 'image/png', byteSize: bytes.length + 1 })).toEqual({ ok: false, reason: 'size_mismatch' })
    const big = new Uint8Array(5 * 1024 * 1024 + 1)
    expect(await validateFileBytes(big, { kind: 'speaker_photo', mimeType: 'image/png', byteSize: big.length })).toEqual({ ok: false, reason: 'too_large' })
  })

  it('rejects malformed or polyglot images', async () => {
    const good = png()
    const corrupt = good.slice()
    corrupt[30] ^= 0xff
    expect(await check(corrupt, 'speaker_photo', 'image/png')).toEqual({ ok: false, reason: 'malformed_png' })
    expect(await check(good.slice(0, good.length - 12), 'speaker_photo', 'image/png')).toEqual({ ok: false, reason: 'malformed_png' })
    expect(await check(concat(good, enc.encode('<script>alert(1)</script>')), 'speaker_photo', 'image/png')).toEqual({ ok: false, reason: 'trailing_data' })
    expect(await check(png(4, 3, [chunk('acTL', new Uint8Array(8))]), 'speaker_photo', 'image/png')).toEqual({ ok: false, reason: 'animated_image' })
    expect(await check(png(9000, 10), 'speaker_photo', 'image/png')).toEqual({ ok: false, reason: 'dimensions_out_of_range' })
    expect(await check(png(0, 10), 'speaker_photo', 'image/png')).toEqual({ ok: false, reason: 'dimensions_out_of_range' })
    expect(await check(jpeg(64, 48, false), 'speaker_photo', 'image/jpeg')).toEqual({ ok: false, reason: 'malformed_jpeg' })
    expect(await check(new Uint8Array([0xff, 0xd8, 0xff, 0xd9]), 'speaker_photo', 'image/jpeg')).toEqual({ ok: false, reason: 'malformed_jpeg' })
    expect(await check(webp(10, 10, -4), 'speaker_photo', 'image/webp')).toEqual({ ok: false, reason: 'trailing_data' })
    expect(await check(webp(10, 10, 4), 'speaker_photo', 'image/webp')).toEqual({ ok: false, reason: 'malformed_webp' })
  })

  it('rejects PDFs with active, embedded or hidden content and encrypted or truncated PDFs', async () => {
    const reject = async (bytes: Uint8Array) => (await check(bytes, 'document', 'application/pdf')) as { reason?: string }
    expect(await reject(pdf(['<< /Type /Catalog /OpenAction << /S /JavaScript /JS (app.alert(1)) >> >>']))).toEqual({ ok: false, reason: 'active_pdf_content' })
    expect(await reject(pdf(['<< /Type /Catalog /OpenAction << /S /J#61vaScript >> >>']))).toEqual({ ok: false, reason: 'active_pdf_content' })
    expect(await reject(pdf(['<< /Type /Action /S /Launch /F (calc.exe) >>']))).toEqual({ ok: false, reason: 'active_pdf_content' })
    expect(await reject(pdf(['<< /Type /Catalog /Names << /EmbeddedFiles 3 0 R >> >>']))).toEqual({ ok: false, reason: 'active_pdf_content' })
    expect(await reject(pdf(['<< /Type /Catalog /AcroForm << /XFA 5 0 R >> >>']))).toEqual({ ok: false, reason: 'active_pdf_content' })
    const hidden = deflateSync(enc.encode('3 0 << /S /JavaScript /JS (this.exportDataObject()) >>'))
    expect(await reject(pdf(undefined, [objStm('', hidden)]))).toEqual({ ok: false, reason: 'active_pdf_content' })
    expect(await reject(pdf(['<< /Type /Catalog >>', '<< /Filter /Standard /V 2 >>', 'trailer << /Encrypt 2 0 R >>']))).toEqual({ ok: false, reason: 'encrypted_pdf' })
    const truncated = pdf()
    expect(await reject(truncated.slice(0, truncated.length - 20))).toEqual({ ok: false, reason: 'malformed_pdf' })
    expect(await reject(concat(enc.encode('%PDF-9.9\n'), pdf().slice(9)))).toEqual({ ok: false, reason: 'malformed_pdf' })
  })

  it('bounds decompression of PDF object streams', async () => {
    const bomb = deflateSync(new Uint8Array(PDF_INFLATE_BUDGET + 1024))
    expect(bomb.length).toBeLessThan(64 * 1024)
    expect(await check(pdf(undefined, [objStm('', bomb)]), 'document', 'application/pdf')).toEqual({ ok: false, reason: 'decompression_limit' })
    const filtered = objStm('/DecodeParms << /Predictor 12 >> ', deflateSync(enc.encode('x')))
    expect(await check(pdf(undefined, [filtered]), 'document', 'application/pdf')).toEqual({ ok: false, reason: 'uninspectable_pdf' })
    const corrupt = objStm('', new Uint8Array([1, 2, 3, 4, 5]))
    expect(await check(pdf(undefined, [corrupt]), 'document', 'application/pdf')).toEqual({ ok: false, reason: 'uninspectable_pdf' })
  })

  it('inspects a PDF at the 25 MB limit within the Edge Function CPU budget', async () => {
    // Binary image streams (skipped) plus many small compressed object streams (inflated and scanned).
    const image = new Uint8Array(512 * 1024).map((_, i) => (i * 7919) & 255)
    const imageStream = concat(enc.encode('20 0 obj\n<< /Type /XObject /Subtype /Image /Length 524288 /Filter /DCTDecode >>\nstream\n'), image, enc.encode('\nendstream\nendobj\n'))
    const dictionaries = deflateSync(enc.encode('1 0 << /Type /Page /Contents 5 0 R /Resources << /Font << /F1 6 0 R >> >> >> '.repeat(4000)))
    const parts: Uint8Array[] = []
    let size = 0
    for (let i = 0; i < 40; i++) {
      // 40 object streams expand to about 13 MB of dictionaries, within the 16 MB budget.
      parts.push(objStm('', dictionaries, 100 + i))
      size += parts[parts.length - 1].length
    }
    while (size < DOCUMENT_LIMIT_BYTES - 1024 * 1024) {
      parts.push(imageStream)
      size += imageStream.length
    }
    const bytes = pdf(undefined, parts)
    expect(bytes.length).toBeLessThanOrEqual(DOCUMENT_LIMIT_BYTES)
    const started = performance.now()
    const result = await check(bytes, 'document', 'application/pdf')
    const elapsed = performance.now() - started
    expect(result).toMatchObject({ ok: true })
    // Supabase Edge Functions allow 2 s of CPU per request; keep a wide margin on this (slower) test runner.
    expect(elapsed).toBeLessThan(1500)
    console.info(`25 MB PDF validated in ${Math.round(elapsed)} ms`)
  }, 20_000)
})
