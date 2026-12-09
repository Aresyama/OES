import { ASSET_BUCKET } from '../lib/assetUrls'
import type { TypedSupabaseClient } from '../lib/supabase'
import type { AssetRow } from './api'
import { checkFile, type AssetKind } from './fileChecks'

export type UploadResult = { ok: true; asset: AssetRow } | { ok: false; message: string; cause?: unknown; stage: 'check' | 'register' | 'upload' | 'finalize' }

/**
 * Upload flow: browser checks -> pending asset record (validated by the
 * database) -> Storage upload to that record's unique path (never overwriting)
 * -> finalize (the database confirms the stored size and type). The new file
 * is not attached to any content until the organizer saves the form, so a
 * published file is never replaced by an unfinished one.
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
    .upload(asset.storage_path ?? `${conferenceId}/${asset.id}`, file, { contentType: verdict.type, upsert: false, cacheControl: '3600' })
  if (stored.error) {
    return { ok: false, stage: 'upload', message: 'The file could not be uploaded. Nothing was changed; try again.', cause: stored.error }
  }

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
