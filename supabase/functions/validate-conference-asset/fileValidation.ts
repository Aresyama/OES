/**
 * Trusted structural validation of uploaded conference files (Phase 014).
 * Pure TypeScript with Web APIs only (DecompressionStream, crypto.subtle), so
 * the same code runs in the Supabase Edge Function (Deno) and in the Vitest
 * suite (Node). It inspects the actual stored bytes; the declared MIME type,
 * file name and browser checks are never trusted.
 *
 * This is not malware scanning: it confirms the format, structure, size and
 * dimensions, rejects trailing payloads in images and rejects PDFs with
 * active or embedded content (see docs/STORAGE.md, docs/SECURITY_REVIEW.md).
 */

export type AssetKind = 'conference_logo' | 'speaker_photo' | 'sponsor_logo' | 'document'
export type AllowedType = 'image/png' | 'image/jpeg' | 'image/webp' | 'application/pdf'

export const IMAGE_LIMIT_BYTES = 5 * 1024 * 1024
export const DOCUMENT_LIMIT_BYTES = 25 * 1024 * 1024
export const MAX_IMAGE_DIMENSION = 8000
/** Total bytes a PDF's compressed object streams may expand to while being inspected. */
export const PDF_INFLATE_BUDGET = 16 * 1024 * 1024
export const PDF_MAX_OBJECT_STREAMS = 2000

export type ValidationReason =
  | 'empty_file'
  | 'too_large'
  | 'size_mismatch'
  | 'kind_mismatch'
  | 'signature_mismatch'
  | 'malformed_png'
  | 'malformed_jpeg'
  | 'malformed_webp'
  | 'malformed_pdf'
  | 'trailing_data'
  | 'dimensions_out_of_range'
  | 'animated_image'
  | 'encrypted_pdf'
  | 'active_pdf_content'
  | 'uninspectable_pdf'
  | 'decompression_limit'
  | 'malformed_file'

export type ValidationResult =
  | { ok: true; type: AllowedType; width: number | null; height: number | null; sha256: string }
  | { ok: false; reason: ValidationReason }

export const limitFor = (kind: AssetKind) => (kind === 'document' ? DOCUMENT_LIMIT_BYTES : IMAGE_LIMIT_BYTES)

class Invalid extends Error {
  readonly reason: ValidationReason
  constructor(reason: ValidationReason) {
    super(reason)
    this.reason = reason
  }
}
const fail = (reason: ValidationReason): never => {
  throw new Invalid(reason)
}

export function sniffType(bytes: Uint8Array): AllowedType | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b)
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (starts(0x52, 0x49, 0x46, 0x46) && ascii(bytes, 8, 4) === 'WEBP') return 'image/webp'
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf'
  return null
}

function ascii(bytes: Uint8Array, start: number, length: number): string {
  let out = ''
  for (let i = start; i < start + length && i < bytes.length; i++) out += String.fromCharCode(bytes[i])
  return out
}
const u32be = (b: Uint8Array, i: number) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0
const u16be = (b: Uint8Array, i: number) => (b[i] << 8) | b[i + 1]
const u32le = (b: Uint8Array, i: number) => (b[i] | (b[i + 1] << 8) | (b[i + 2] << 16) | (b[i + 3] << 24)) >>> 0
const u24le = (b: Uint8Array, i: number) => b[i] | (b[i + 1] << 8) | (b[i + 2] << 16)

function checkDimensions(width: number, height: number) {
  if (!(width >= 1 && height >= 1 && width <= MAX_IMAGE_DIMENSION && height <= MAX_IMAGE_DIMENSION)) fail('dimensions_out_of_range')
  return { width, height }
}

// --- PNG ---------------------------------------------------------------------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256)
  for (let n = 0; n < 256; n++) {
    let c = n
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1
    table[n] = c >>> 0
  }
  return table
})()
function crc32(bytes: Uint8Array, start: number, end: number): number {
  let c = 0xffffffff
  for (let i = start; i < end; i++) c = CRC_TABLE[(c ^ bytes[i]) & 0xff] ^ (c >>> 8)
  return (c ^ 0xffffffff) >>> 0
}

function inspectPng(b: Uint8Array) {
  let offset = 8
  let size: { width: number; height: number } | null = null
  let sawData = false
  let first = true
  while (offset < b.length) {
    if (offset + 12 > b.length) fail('malformed_png')
    const length = u32be(b, offset)
    const type = ascii(b, offset + 4, 4)
    if (!/^[A-Za-z]{4}$/.test(type) || length > b.length - offset - 12) fail('malformed_png')
    const dataStart = offset + 8
    const dataEnd = dataStart + length
    if (crc32(b, offset + 4, dataEnd) !== u32be(b, dataEnd)) fail('malformed_png')
    if (first && type !== 'IHDR') fail('malformed_png')
    first = false
    if (type === 'IHDR') {
      if (size || length !== 13) fail('malformed_png')
      const depth = b[dataStart + 8]
      const color = b[dataStart + 9]
      const allowed: Record<number, number[]> = { 0: [1, 2, 4, 8, 16], 2: [8, 16], 3: [1, 2, 4, 8], 4: [8, 16], 6: [8, 16] }
      if (!allowed[color]?.includes(depth) || b[dataStart + 10] !== 0 || b[dataStart + 11] !== 0 || b[dataStart + 12] > 1) fail('malformed_png')
      size = checkDimensions(u32be(b, dataStart), u32be(b, dataStart + 4))
    } else if (type === 'acTL') {
      fail('animated_image')
    } else if (type === 'IDAT') {
      sawData = true
    } else if (type === 'IEND') {
      if (length !== 0 || !sawData || !size) fail('malformed_png')
      if (dataEnd + 4 !== b.length) fail('trailing_data')
      return size
    }
    offset = dataEnd + 4
  }
  return fail('malformed_png')
}

// --- JPEG --------------------------------------------------------------------
function inspectJpeg(b: Uint8Array) {
  let offset = 2
  let size: { width: number; height: number } | null = null
  while (offset < b.length) {
    if (b[offset] !== 0xff) fail('malformed_jpeg')
    while (b[offset] === 0xff) offset++ // fill bytes
    const marker = b[offset++]
    if (marker === undefined || marker === 0x00 || marker === 0xd8) fail('malformed_jpeg')
    if (marker === 0xd9) {
      if (!size) fail('malformed_jpeg')
      // Some cameras append data after the end marker; it is not decoded or served as anything else.
      return size
    }
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) continue
    if (offset + 2 > b.length) fail('malformed_jpeg')
    const length = u16be(b, offset)
    if (length < 2 || offset + length > b.length) fail('malformed_jpeg')
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isFrame) {
      if (length < 8) fail('malformed_jpeg')
      size = checkDimensions(u16be(b, offset + 5), u16be(b, offset + 3))
    }
    offset += length
    if (marker === 0xda) {
      if (!size) fail('malformed_jpeg')
      // Entropy-coded data: runs until a marker other than stuffing (FF00) or a restart marker.
      while (offset < b.length - 1) {
        if (b[offset] === 0xff && b[offset + 1] !== 0x00 && !(b[offset + 1] >= 0xd0 && b[offset + 1] <= 0xd7) && b[offset + 1] !== 0xff) break
        offset++
      }
      if (offset >= b.length - 1) fail('malformed_jpeg')
    }
  }
  return fail('malformed_jpeg')
}

// --- WebP --------------------------------------------------------------------
function inspectWebp(b: Uint8Array) {
  const riffSize = u32le(b, 4)
  if (riffSize + 8 !== b.length || riffSize < 12) fail(riffSize + 8 < b.length ? 'trailing_data' : 'malformed_webp')
  let offset = 12
  let size: { width: number; height: number } | null = null
  let image = false
  while (offset < b.length) {
    if (offset + 8 > b.length) fail('malformed_webp')
    const type = ascii(b, offset, 4)
    const length = u32le(b, offset + 4)
    const data = offset + 8
    if (length > b.length - data) fail('malformed_webp')
    if (type === 'VP8X') {
      if (length < 10) fail('malformed_webp')
      if (b[data] & 0x02) fail('animated_image')
      size = checkDimensions(u24le(b, data + 4) + 1, u24le(b, data + 7) + 1)
    } else if (type === 'ANIM' || type === 'ANMF') {
      fail('animated_image')
    } else if (type === 'VP8 ') {
      if (length < 10 || b[data + 3] !== 0x9d || b[data + 4] !== 0x01 || b[data + 5] !== 0x2a) fail('malformed_webp')
      const frame = checkDimensions((b[data + 6] | (b[data + 7] << 8)) & 0x3fff, (b[data + 8] | (b[data + 9] << 8)) & 0x3fff)
      size ??= frame
      image = true
    } else if (type === 'VP8L') {
      if (length < 5 || b[data] !== 0x2f) fail('malformed_webp')
      const bits = u32le(b, data + 1)
      const frame = checkDimensions((bits & 0x3fff) + 1, ((bits >>> 14) & 0x3fff) + 1)
      size ??= frame
      image = true
    }
    offset = data + length + (length % 2)
  }
  if (offset !== b.length || !image || !size) fail('malformed_webp')
  return size!
}

// --- PDF ---------------------------------------------------------------------
/** PDF names that carry scripts, launch programs, embed files or submit data. */
const ACTIVE_PDF_NAMES = new Set(['JavaScript', 'JS', 'Launch', 'EmbeddedFile', 'EmbeddedFiles', 'RichMedia', 'XFA', 'SubmitForm', 'ImportData', 'GoToE'])
const isDelimiter = (c: number) => c <= 0x20 || '()<>[]{}/%'.includes(String.fromCharCode(c))

/** Names (with #xx escapes decoded) in a region of PDF syntax. */
function* pdfNames(b: Uint8Array, start: number, end: number): Generator<string> {
  for (let i = start; i < end; i++) {
    if (b[i] !== 0x2f) continue
    let name = ''
    let j = i + 1
    while (j < end && !isDelimiter(b[j]) && name.length < 64) {
      if (b[j] === 0x23 && j + 2 < end) {
        const code = Number.parseInt(ascii(b, j + 1, 2), 16)
        if (!Number.isNaN(code)) {
          name += String.fromCharCode(code)
          j += 3
          continue
        }
      }
      name += String.fromCharCode(b[j])
      j++
    }
    yield name
    i = j - 1
  }
}

function indexOf(b: Uint8Array, needle: string, from: number, to = b.length): number {
  const first = needle.charCodeAt(0)
  outer: for (let i = from; i <= to - needle.length; i++) {
    if (b[i] !== first) continue
    for (let k = 1; k < needle.length; k++) if (b[i + k] !== needle.charCodeAt(k)) continue outer
    return i
  }
  return -1
}

/** Position of the last " obj" keyword before `before` (not "endobj"), or -1. */
function lastObjHeader(b: Uint8Array, before: number): number {
  for (let i = before - 3; i >= Math.max(0, before - 4096); i--) {
    if (b[i] === 0x6f && b[i + 1] === 0x62 && b[i + 2] === 0x6a && b[i - 1] !== 0x64) return i
  }
  return -1
}

async function inflateLimited(data: Uint8Array, budget: { left: number }): Promise<Uint8Array> {
  const source = new ReadableStream<Uint8Array>({
    start(controller) {
      controller.enqueue(data)
      controller.close()
    },
  })
  const stream = source.pipeThrough(new DecompressionStream('deflate') as unknown as ReadableWritablePair<Uint8Array, Uint8Array>)
  const reader = stream.getReader()
  const chunks: Uint8Array[] = []
  let total = 0
  try {
    for (;;) {
      const { done, value } = await reader.read()
      if (done) break
      total += value.length
      budget.left -= value.length
      if (budget.left < 0) {
        await reader.cancel()
        fail('decompression_limit')
      }
      chunks.push(value)
    }
  } catch (error) {
    if (error instanceof Invalid) throw error
    fail('uninspectable_pdf')
  }
  const out = new Uint8Array(total)
  let offset = 0
  for (const chunk of chunks) {
    out.set(chunk, offset)
    offset += chunk.length
  }
  return out
}

function checkNames(b: Uint8Array, start: number, end: number) {
  for (const name of pdfNames(b, start, end)) {
    if (name === 'Encrypt') fail('encrypted_pdf')
    if (ACTIVE_PDF_NAMES.has(name)) fail('active_pdf_content')
  }
}

async function inspectPdf(b: Uint8Array) {
  if (!/^%PDF-(1\.[0-7]|2\.0)/.test(ascii(b, 0, 8))) fail('malformed_pdf')
  const tail = ascii(b, Math.max(0, b.length - 1024), 1024)
  if (!tail.includes('%%EOF') || indexOf(b, 'startxref', Math.max(0, b.length - 4096)) < 0) fail('malformed_pdf')
  const budget = { left: PDF_INFLATE_BUDGET }
  let objectStreams = 0
  let cursor = 0
  // Walk the file, inspecting PDF syntax and skipping stream payloads, except
  // object streams (compressed dictionaries), which are inflated and inspected.
  for (;;) {
    const keyword = indexOf(b, 'stream', cursor)
    if (keyword < 0) break
    const isStreamStart = (b[keyword + 6] === 0x0d || b[keyword + 6] === 0x0a) && b[keyword - 1] !== 0x64 /* not "endstream" */
    if (!isStreamStart) {
      checkNames(b, cursor, keyword + 6)
      cursor = keyword + 6
      continue
    }
    checkNames(b, cursor, keyword)
    // The stream's dictionary: from the object header ("N G obj") to the stream keyword.
    const header = Math.max(lastObjHeader(b, keyword), keyword - 4096, 0)
    const dictTail = ascii(b, header, keyword - header)
    let dataStart = keyword + 6
    if (b[dataStart] === 0x0d) dataStart++
    if (b[dataStart] === 0x0a) dataStart++
    const end = indexOf(b, 'endstream', dataStart)
    if (end < 0) fail('malformed_pdf')
    if (/\/Type\s*\/ObjStm/.test(dictTail)) {
      if (++objectStreams > PDF_MAX_OBJECT_STREAMS) fail('decompression_limit')
      if (!/\/Filter\s*\/FlateDecode/.test(dictTail) || /\/DecodeParms/.test(dictTail)) fail('uninspectable_pdf')
      let payloadEnd = end
      while (payloadEnd > dataStart && (b[payloadEnd - 1] === 0x0a || b[payloadEnd - 1] === 0x0d)) payloadEnd--
      const inflated = await inflateLimited(b.subarray(dataStart, payloadEnd), budget)
      checkNames(inflated, 0, inflated.length)
    }
    cursor = end + 9
  }
  checkNames(b, cursor, b.length)
}

// --- Entry point -------------------------------------------------------------
async function sha256Hex(bytes: Uint8Array): Promise<string> {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes as BufferSource))
  return Array.from(digest, (x) => x.toString(16).padStart(2, '0')).join('')
}

/**
 * Validates stored bytes against the asset record (kind, declared type and size).
 * Bounded: the caller must not pass more than limitFor(kind) bytes; PDF object
 * streams may expand to at most PDF_INFLATE_BUDGET bytes in total.
 */
export async function validateFileBytes(
  bytes: Uint8Array,
  expected: { kind: AssetKind; mimeType: string; byteSize: number },
): Promise<ValidationResult> {
  try {
    if (bytes.length === 0) fail('empty_file')
    if (bytes.length > limitFor(expected.kind)) fail('too_large')
    if (bytes.length !== expected.byteSize) fail('size_mismatch')
    const type = sniffType(bytes)
    if (!type || type !== expected.mimeType) fail('signature_mismatch')
    if ((expected.kind === 'document') !== (type === 'application/pdf')) fail('kind_mismatch')
    let size: { width: number; height: number } | null = null
    if (type === 'image/png') size = inspectPng(bytes)
    else if (type === 'image/jpeg') size = inspectJpeg(bytes)
    else if (type === 'image/webp') size = inspectWebp(bytes)
    else await inspectPdf(bytes)
    return { ok: true, type: type!, width: size?.width ?? null, height: size?.height ?? null, sha256: await sha256Hex(bytes) }
  } catch (error) {
    if (error instanceof Invalid) return { ok: false, reason: error.reason }
    return { ok: false, reason: 'malformed_file' }
  }
}
