/**
 * Browser-side file checks before upload, for immediate feedback only. They
 * are not trusted: the stored bytes are inspected again on the server
 * (supabase/functions/validate-conference-asset) before a file can be
 * finalized, and the database and Storage enforce the type allow-list and
 * size limits. No malware scanning exists (docs/STORAGE.md).
 */
export type AssetKind = 'conference_logo' | 'speaker_photo' | 'sponsor_logo' | 'document'

export const IMAGE_LIMIT_BYTES = 5 * 1024 * 1024
export const DOCUMENT_LIMIT_BYTES = 25 * 1024 * 1024
export const MAX_IMAGE_DIMENSION = 8000

export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp'] as const
export type AllowedType = (typeof IMAGE_TYPES)[number] | 'application/pdf'

export const kindLabels: Record<AssetKind, string> = {
  conference_logo: 'conference logo',
  speaker_photo: 'speaker photograph',
  sponsor_logo: 'sponsor logo',
  document: 'PDF document',
}

export const acceptFor = (kind: AssetKind) => (kind === 'document' ? 'application/pdf,.pdf' : 'image/png,image/jpeg,image/webp,.png,.jpg,.jpeg,.webp')

/** Detects the real type from the first bytes, ignoring the name and declared type. */
export function sniffType(bytes: Uint8Array): AllowedType | null {
  const starts = (...sig: number[]) => sig.every((b, i) => bytes[i] === b)
  if (starts(0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a)) return 'image/png'
  if (starts(0xff, 0xd8, 0xff)) return 'image/jpeg'
  if (starts(0x52, 0x49, 0x46, 0x46) && bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50) return 'image/webp'
  if (starts(0x25, 0x50, 0x44, 0x46, 0x2d)) return 'application/pdf'
  return null
}

export type FileCheck =
  | { ok: true; type: AllowedType; width: number | null; height: number | null }
  | { ok: false; message: string }

async function headBytes(file: Blob): Promise<Uint8Array> {
  return new Uint8Array(await file.slice(0, 16).arrayBuffer())
}

async function imageSize(file: Blob): Promise<{ width: number; height: number } | null> {
  if (typeof createImageBitmap === 'function') {
    try {
      const bitmap = await createImageBitmap(file)
      const size = { width: bitmap.width, height: bitmap.height }
      bitmap.close()
      return size
    } catch {
      return null
    }
  }
  return null
}

/** Validates type, signature, size and (for images) that the image decodes within limits. */
export async function checkFile(
  file: File,
  kind: AssetKind,
  measure: (file: Blob) => Promise<{ width: number; height: number } | null> = imageSize,
): Promise<FileCheck> {
  const isDocument = kind === 'document'
  const limit = isDocument ? DOCUMENT_LIMIT_BYTES : IMAGE_LIMIT_BYTES
  if (file.size === 0) return { ok: false, message: 'The file is empty.' }
  if (file.size > limit) {
    return { ok: false, message: `The file is too large. The limit is ${isDocument ? '25 MB' : '5 MB'}.` }
  }
  const type = sniffType(await headBytes(file))
  if (isDocument) {
    if (type !== 'application/pdf') return { ok: false, message: 'Choose a PDF file. Other document types are not supported.' }
    return { ok: true, type, width: null, height: null }
  }
  if (!type || type === 'application/pdf') {
    return { ok: false, message: 'Choose a PNG, JPEG or WebP image. SVG and other formats are not supported.' }
  }
  const size = await measure(file)
  if (!size) return { ok: false, message: 'The image could not be read. It may be damaged; try another file.' }
  if (size.width > MAX_IMAGE_DIMENSION || size.height > MAX_IMAGE_DIMENSION || size.width < 1 || size.height < 1) {
    return { ok: false, message: `The image must be at most ${MAX_IMAGE_DIMENSION} pixels wide and high.` }
  }
  return { ok: true, type, width: size.width, height: size.height }
}

export function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} bytes`
  if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`
}
