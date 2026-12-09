# File storage (Phase 010)

## Model
- One private Supabase Storage bucket, `conference-assets` (25 MB limit; PNG, JPEG, WebP, PDF only). Object path: `<conference_id>/<asset_id>`.
- Each file has a `public.conference_assets` record (kind `conference_logo`, `speaker_photo`, `sponsor_logo` or `document`; type; size; image dimensions; sanitized label; status `pending` or `ready`). References: `conferences.logo_asset_id`, `speakers.photo_asset_id`, `sponsors.logo_asset_id`, `resources.asset_id`, with conference-scoped composite foreign keys (`ON DELETE RESTRICT`) and triggers that accept only ready assets of the right kind.

## Upload flow (`src/admin/uploads.ts`)
1. Browser check: size (images 5 MB, PDFs 25 MB), content signature (magic bytes, not the file name), image decodes within 8000 px. SVG and HTML are never accepted.
2. `admin_create_asset` registers a pending record (admin and aal2 required; limited number of pending uploads).
3. Upload to the exact pending path (`upsert: false`); the insert policy allows only that path.
4. `admin_finalize_asset` checks the stored object's size and MIME type against the record and marks it ready.
A new file becomes visible only after the surrounding form is saved.

## Delivery
- Never public by path. Attendees and administrators receive signed URLs (1 hour) from `createSignedUrls`; the Storage select policy signs only files referenced by published content of a published conference (or any file for that conference's administrators). There is no arbitrary-path signing endpoint.
- Signed URL limits: a URL works for anyone who has it until it expires (up to 1 hour). Unpublishing content or removing a file stops new URLs from being issued, but does not revoke URLs already handed out; a removed object stops resolving immediately.
- Signed URLs are cached in memory only (`src/lib/assetUrls.ts`); a file that cannot be signed is omitted and the screen falls back to its no-image state.
- CSP `img-src` allows the development Supabase origin for signed image URLs.

## Removal
Files in use cannot be removed. Removing deletes the object (policy: admin, unused) and then the record (`admin_forget_asset`).

## Limits and not implemented
- No malware scanning. Content checks are signature, size, decodability and server-side metadata comparison; a server-side content-signature check would need an Edge Function (not deployed in this phase).
- Attendee profile photographs remain disabled.
- Registration spreadsheets are never uploaded to storage.
