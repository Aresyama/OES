# File storage (Phase 010, hardened in Phase 014)

## Model
- One private Supabase Storage bucket, `conference-assets` (25 MB limit; PNG, JPEG, WebP, PDF only). Object path: `<conference_id>/<asset_id>`.
- Each file has a `public.conference_assets` record (kind `conference_logo`, `speaker_photo`, `sponsor_logo` or `document`; type; size; image dimensions; sanitized label; status `pending` or `ready`). References: `conferences.logo_asset_id`, `speakers.photo_asset_id`, `sponsors.logo_asset_id`, `resources.asset_id`, with conference-scoped composite foreign keys (`ON DELETE RESTRICT`) and triggers that accept only ready assets of the right kind.

## Upload flow (`src/admin/uploads.ts`)
1. Browser pre-check (convenience only, not trusted): size (images 5 MB, PDFs 25 MB), content signature (magic bytes, not the file name), image decodes within 8000 px. SVG and HTML are never accepted.
2. `admin_create_asset` registers a pending record (admin and aal2 required; limited number of pending uploads).
3. Upload to the exact pending path (`upsert: false`, `cacheControl` 900 s); the insert policy allows only that path.
4. **Trusted server check (Phase 014):** the browser calls the Edge Function `validate-conference-asset` with the asset id. The function acts with the administrator's own token, reads the path from the record (`admin_asset_validation_target`), downloads the object and inspects the bytes (`supabase/functions/validate-conference-asset/fileValidation.ts`, rules in SECURITY_REVIEW.md). Only the service role can record the result (`service_record_asset_validation`), bound to the Storage object id, with server-measured dimensions and a SHA-256 checksum.
5. `admin_finalize_asset` requires a passing check for the current object, checks size and MIME type against the record, and marks it ready.
A new file becomes visible only after the surrounding form is saved. If the function is unavailable, the upload stops with "could not be checked" and nothing is published.

### Validation states (`conference_assets.validation_status`)
| State | Meaning | Can be newly attached | Served to attendees where already used |
|---|---|---|---|
| `unchecked` | Uploaded, not yet checked | No | No |
| `passed` | Server check passed for this exact object | Yes | Yes |
| `failed` | Server check failed (`validation_error` gives the reason) | No | No |
| `legacy_unverified` | Ready before Phase 014 | No, until "Check file" passes | Yes |

**Revalidating older files:** Admin > Files shows "Not checked by the server" with a **Check file** button. A pass makes the file usable everywhere; a failure stops it from being served and lists the reason, so replace it. On development, the two existing files (one PDF, one speaker photo) became `legacy_unverified` and stay visible until checked.

### Deploying the function (owner)
Dashboard > Edge Functions > Deploy a new function > name `validate-conference-asset`, paste `index.ts` and `fileValidation.ts` (or `supabase functions deploy validate-conference-asset --no-verify-jwt`), turn **Verify JWT off** (the function verifies the caller itself; `supabase/config.jsonc`), and add the secret `ALLOWED_ORIGINS` (for development `https://development.oes-dev.pages.dev`). No other secret is needed: Supabase provides the URL and keys.

## Delivery
- Never public by path. Attendees and administrators receive signed URLs (15 minutes since Phase 014; reused in memory until 5 minutes before expiry) from `createSignedUrls`; the Storage select policy signs only files referenced by published content of a published conference (or any file for that conference's administrators). There is no arbitrary-path signing endpoint.
- Signed URL limits: a URL works for anyone who has it until it expires (up to 15 minutes). Unpublishing content or removing a file stops new URLs from being issued, but does not revoke URLs already handed out; a removed object stops resolving immediately.
- Signed URLs are cached in memory only (`src/lib/assetUrls.ts`); a file that cannot be signed is omitted and the screen falls back to its no-image state.
- CSP `img-src` allows only the build's Supabase origin for signed image URLs (generated `_headers`).

## Removal
Files in use cannot be removed. Removing deletes the object (policy: admin, unused) and then the record (`admin_forget_asset`).

## Limits and not implemented
- **No malware scanning** and no third-party scanning service. The server check verifies structure, type, size, dimensions and absence of active PDF content; it cannot prove a file is harmless. Residual risk and mitigations: SECURITY_REVIEW.md, "Trusted file validation".
- Limits kept at images 5 MB and documents 25 MB (a 25 MB PDF is inspected in about 0.4 s locally; confirm timing on hosted Edge Functions).
- Attendee profile photographs remain disabled.
- Registration spreadsheets are never uploaded to storage.
