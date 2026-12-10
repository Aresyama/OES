import { ASSET_BUCKET } from '../lib/assetUrls'
import type { TypedSupabaseClient } from '../lib/supabase'
import type { AssetRow } from './api'
import { checkFile, type AssetKind } from './fileChecks'

export type UploadResult =
  | { ok: true; asset: AssetRow }
  | { ok: false; message: string; cause?: unknown; stage: 'check' | 'register' | 'upload' | 'validate' | 'finalize' }

export const VALIDATION_FUNCTION = 'validate-conference-asset'

/** Organizer-facing explanations for the trusted validator's reason codes. */
export const validationMessages: Record<string, string> = {
  too_large: 'The file is larger than the limit.',
  size_mismatch: 'The stored file is incomplete. Upload it again.',
  kind_mismatch: 'This kind of file cannot be used here.',
  signature_mismatch: 'The file content does not match a PNG, JPEG, WebP or PDF file, whatever its name says.',
  malformed_png: 'The PNG file is damaged or not a standard PNG.',
  malformed_jpeg: 'The JPEG file is damaged or not a standard JPEG.',
  malformed_webp: 'The WebP file is damaged or not a standard WebP image.',
  malformed_pdf: 'The PDF is damaged or incomplete.',
  malformed_file: 'The file could not be read.',
  trailing_data: 'The image contains extra data after the picture. Export or save it again as a new image.',
  dimensions_out_of_range: 'The image must be at most 8000 pixels wide and high.',
  animated_image: 'Animated images are not supported. Use a still image.',
  encrypted_pdf: 'Password-protected or encrypted PDFs cannot be checked. Save an unprotected copy.',
  active_pdf_content: 'The PDF contains scripts, attachments, forms that submit data or other active content. Export it again as a plain PDF (for example, Print to PDF).',
  uninspectable_pdf: 'The PDF uses a structure that cannot be checked. Export it again as a standard PDF (for example, Print to PDF).',
  decompression_limit: 'The PDF is too complex to check. Export it again or reduce its size.',
  empty_file: 'The file is empty.',
}

export type ValidationOutcome = { ok: true } | { ok: false; message: string; cause?: unknown; failed: boolean }

/**
 * Asks the trusted server validator to inspect the stored file. The server
 * decides; nothing the browser sends counts as proof. Network or service
 * failures never mark a file as checked.
 */
export async function validateStoredAsset(client: TypedSupabaseClient, assetId: string): Promise<ValidationOutcome> {
  try {
    const { data, error } = await client.functions.invoke(VALIDATION_FUNCTION, { body: { assetId } })
    if (error) return { ok: false, failed: false, cause: error, message: 'The file could not be checked by the server right now. Nothing was attached; try again shortly.' }
    const result = data as { ok?: boolean; status?: string; reason?: string } | null
    if (result?.ok === true && result.status === 'passed') return { ok: true }
    if (result?.status === 'failed') {
      return { ok: false, failed: true, message: `The server check rejected this file. ${validationMessages[result.reason ?? ''] ?? 'The file could not be accepted.'}` }
    }
    return { ok: false, failed: false, message: 'The file could not be checked by the server right now. Nothing was attached; try again shortly.' }
  } catch (cause) {
    return { ok: false, failed: false, cause, message: 'The file could not be checked by the server right now. Nothing was attached; try again shortly.' }
  }
}

/**
 * Upload flow: browser checks (quick feedback only) -> pending asset record
 * (validated by the database) -> Storage upload to that record's unique path
 * (never overwriting) -> trusted server validation of the stored bytes (Edge
 * Function) -> finalize (the database requires a passing server result for
 * the current object). The new file is not attached to any content until the
 * organizer saves the form, so a published file is never replaced by an
 * unfinished or unchecked one.
 */
export async function uploadAsset(
  client: TypedSupabaseClient,
  conferenceId: string,
  kind: AssetKind,
  file: File,
  check: typeof checkFile = checkFile,
): Promise<UploadResult> {
  const verdict = await check(file, kind)
  if (!verdict.ok) return { ok: false, stage: 'check', message: verdict.message }

  const created = await client.rpc('admin_create_asset', {
    p_conference_id: conferenceId,
    p_kind: kind,
    p_mime_type: verdict.type,
    p_byte_size: file.size,
    // The database accepts NULL dimensions for documents; generated types do not say so.
    p_width: verdict.width as number,
    p_height: verdict.height as number,
    p_label: file.name,
  })
  if (created.error || !created.data) return { ok: false, stage: 'register', message: 'The upload could not be started.', cause: created.error }
  const asset = created.data as AssetRow

  const stored = await client.storage
    .from(ASSET_BUCKET)
    .upload(asset.storage_path ?? `${conferenceId}/${asset.id}`, file, { contentType: verdict.type, upsert: false, cacheControl: '900' })
  if (stored.error) {
    return { ok: false, stage: 'upload', message: 'The file could not be uploaded. Nothing was changed; try again.', cause: stored.error }
  }

  const validated = await validateStoredAsset(client, asset.id)
  if (!validated.ok) return { ok: false, stage: 'validate', message: validated.message, cause: validated.cause }

  const finalized = await client.rpc('admin_finalize_asset', { p_asset_id: asset.id })
  if (finalized.error || !finalized.data) {
    return {
      ok: false,
      stage: 'finalize',
      message: 'The file was uploaded but could not be confirmed. It has not been attached; try again. The unused copy can be removed under Settings, Uploaded files.',
      cause: finalized.error,
    }
  }
  return { ok: true, asset: finalized.data as AssetRow }
}
