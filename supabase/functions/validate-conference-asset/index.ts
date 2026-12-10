// Supabase Edge Function: trusted validation of an uploaded conference file.
//
// POST { "assetId": "<uuid>" } with the administrator's session token.
// 1. The asset is resolved through admin_asset_validation_target using the
//    CALLER's token, so the database itself checks the conference
//    administrator assignment, aal2 and MFA age. The caller supplies only the
//    asset id; the storage path comes from the asset record.
// 2. The stored object is downloaded with the caller's token (the Storage
//    policy allows administrators to read their conference's files) after its
//    recorded size is checked against the limits, so oversized objects are
//    never read.
// 3. The bytes are inspected (fileValidation.ts).
// 4. The result is recorded through service_record_asset_validation with the
//    project's secret key, bound to the inspected object's id. Only this step
//    uses a privileged key, and it never leaves this function.
//
// Deploy: docs/STORAGE.md (verify_jwt off: the function authorizes through the
// database with the caller's token). Required secret: ALLOWED_ORIGINS.
import { createClient } from 'npm:@supabase/supabase-js@2'
import { limitFor, validateFileBytes, type AssetKind } from './fileValidation.ts'

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!
const firstKey = (json: string | undefined) => {
  try {
    return json ? (JSON.parse(json) as Record<string, string>).default ?? null : null
  } catch {
    return null
  }
}
const PUBLISHABLE_KEY = firstKey(Deno.env.get('SUPABASE_PUBLISHABLE_KEYS')) ?? Deno.env.get('SUPABASE_ANON_KEY')!
const SECRET_KEY = firstKey(Deno.env.get('SUPABASE_SECRET_KEYS')) ?? Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!
const ALLOWED_ORIGINS = (Deno.env.get('ALLOWED_ORIGINS') ?? '').split(',').map((o) => o.trim()).filter(Boolean)
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function cors(origin: string | null): Record<string, string> {
  const allowed = origin && ALLOWED_ORIGINS.includes(origin) ? origin : ''
  return {
    ...(allowed ? { 'Access-Control-Allow-Origin': allowed } : {}),
    'Access-Control-Allow-Methods': 'POST, OPTIONS',
    'Access-Control-Allow-Headers': 'authorization, apikey, content-type, x-client-info',
    'Access-Control-Max-Age': '600',
    Vary: 'Origin',
  }
}

Deno.serve(async (req) => {
  const origin = req.headers.get('Origin')
  const headers = { ...cors(origin), 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  const reply = (status: number, body: Record<string, unknown>) => new Response(JSON.stringify(body), { status, headers })

  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers })
  if (req.method !== 'POST') return reply(405, { error: 'method_not_allowed' })
  if (origin && !ALLOWED_ORIGINS.includes(origin)) return reply(403, { error: 'origin_not_allowed' })

  const authorization = req.headers.get('Authorization')
  if (!authorization?.startsWith('Bearer ')) return reply(401, { error: 'not_signed_in' })
  if (Number(req.headers.get('Content-Length') ?? '0') > 1024) return reply(413, { error: 'request_too_large' })

  let assetId: unknown
  try {
    assetId = ((await req.json()) as { assetId?: unknown }).assetId
  } catch {
    return reply(400, { error: 'invalid_request' })
  }
  if (typeof assetId !== 'string' || !UUID.test(assetId)) return reply(400, { error: 'invalid_request' })

  const caller = createClient(SUPABASE_URL, PUBLISHABLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
    global: { headers: { Authorization: authorization } },
  })
  const target = await caller.rpc('admin_asset_validation_target', { p_asset_id: assetId }).single()
  if (target.error || !target.data) {
    const code = target.error?.code
    if (code === '42501' || code === 'PGRST301' || code === 'PGRST303') return reply(403, { error: 'not_authorized' })
    if (code === 'P0002') return reply(404, { error: 'upload_missing' })
    return reply(502, { error: 'unavailable' })
  }
  const t = target.data as {
    asset_id: string; kind: AssetKind; mime_type: string; byte_size: number; storage_path: string
    status: string; validation_status: string; object_id: string; object_size: number; actor_user_id: string
  }
  if (t.validation_status === 'passed' && t.status === 'ready') return reply(200, { ok: true, status: 'passed' })

  const record = async (passed: boolean, reason: string | null, width: number | null, height: number | null, sha256: string | null) => {
    const service = createClient(SUPABASE_URL, SECRET_KEY, { auth: { persistSession: false, autoRefreshToken: false } })
    const result = await service.rpc('service_record_asset_validation', {
      p_asset_id: t.asset_id, p_object_id: t.object_id, p_passed: passed, p_error: reason,
      p_width: width, p_height: height, p_sha256: sha256, p_actor: t.actor_user_id,
    })
    if (result.error) return reply(result.error.code === '40001' ? 409 : 502, { error: result.error.code === '40001' ? 'object_changed' : 'unavailable' })
    return reply(200, passed ? { ok: true, status: 'passed' } : { ok: false, status: 'failed', reason })
  }

  // Never read more than the limit: the recorded object size is checked first.
  if (t.object_size > limitFor(t.kind)) return record(false, 'too_large', null, null, null)
  if (t.object_size !== t.byte_size) return record(false, 'size_mismatch', null, null, null)

  const download = await caller.storage.from('conference-assets').download(t.storage_path)
  if (download.error || !download.data) return reply(502, { error: 'unavailable' })
  if (download.data.size > limitFor(t.kind)) return record(false, 'too_large', null, null, null)
  const bytes = new Uint8Array(await download.data.arrayBuffer())

  const verdict = await validateFileBytes(bytes, { kind: t.kind, mimeType: t.mime_type, byteSize: t.byte_size })
  return verdict.ok ? record(true, null, verdict.width, verdict.height, verdict.sha256) : record(false, verdict.reason, null, null, null)
})
