import type { TypedSupabaseClient } from './supabase'

/**
 * Delivery of uploaded conference files from the private Storage bucket.
 * Files are never public by path: the Storage server signs a URL only when
 * Row Level Security allows it (published content of a published conference,
 * or an administrator of that conference). Signed URLs work for anyone who has
 * them until they expire, so they are short-lived and cached only in memory.
 */
export const ASSET_BUCKET = 'conference-assets'
export const SIGNED_URL_SECONDS = 60 * 60
const REUSE_MARGIN_MS = 10 * 60 * 1000

export const assetPath = (conferenceId: string, assetId: string) => `${conferenceId}/${assetId}`

const cache = new Map<string, { url: string; expiresAt: number }>()

/** Test helper. */
export function clearAssetUrlCache() {
  cache.clear()
}

/**
 * Signed URLs for the given storage paths. Paths that cannot be signed (not
 * published, removed, or a failed request) are simply absent from the result,
 * so callers fall back to their no-image presentation.
 */
export async function signAssetPaths(client: TypedSupabaseClient, paths: readonly string[]): Promise<Map<string, string>> {
  const now = Date.now()
  const result = new Map<string, string>()
  const missing: string[] = []
  for (const path of new Set(paths)) {
    const cached = cache.get(path)
    if (cached && cached.expiresAt - now > REUSE_MARGIN_MS) result.set(path, cached.url)
    else missing.push(path)
  }
  if (missing.length === 0) return result
  try {
    const { data, error } = await client.storage.from(ASSET_BUCKET).createSignedUrls(missing, SIGNED_URL_SECONDS)
    if (error || !data) return result
    for (const entry of data) {
      if (!entry.path || !entry.signedUrl || entry.error) continue
      cache.set(entry.path, { url: entry.signedUrl, expiresAt: now + SIGNED_URL_SECONDS * 1000 })
      result.set(entry.path, entry.signedUrl)
    }
  } catch {
    // Images and documents are optional: content still loads without them.
  }
  return result
}

/** A signed URL that does not expire soon is reused; removal drops it. */
export function forgetAssetPath(path: string) {
  cache.delete(path)
}
