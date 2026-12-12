# Security review (Phase 014, release review Phase 015A)

Technical review by the development team on 2026-12-10. It does not replace the university's security, privacy and procurement reviews.

## Scope and method
- Read-only queries against the development database (`njrhqkhmeipbuqptesyx`) for RLS, policies, grants, function privileges and storage configuration. Production (`azmszfrkufuforbgnpjn`) is paused and was not accessed.
- Database tests: suites 01 to 16 on local PostgreSQL 16 with Supabase stand-ins (693 assertions). New suite 16 (48) covers Phase 014. Running `ALL_SUITES.sql` on development is an owner step (SQL Editor).
- Concurrency: two genuine PostgreSQL connections on a local scratch database (`scripts/local-db/concurrency/`), 16 of 16 checks pass (PostgreSQL 16.15). Never run against the demonstration database.
- Phase 015A.1 addendum (2026-12-12): suite 17 (109 assertions, Saved People: owner-only access, administrator denial at aal2, lifecycle deletion, no audit of note text) brings suites 01 to 17 to 802 assertions, passing locally and on development; concurrency checks 22 of 22 (save versus withdrawal, simultaneous note edits). Notes are protected by RLS-equivalent function checks and storage encryption at rest, not end-to-end encryption; privileged infrastructure operators can technically read them.
- Browser: Chromium with the generated `_headers` applied (no CSP violations on attendee pages, administration sign-in, service worker and manifest).
- Static review of the frontend for injection, dependency audit, and secret scans of Git history and build output.

## Database authorization audit (development, before the Phase 014 migration)
| Area | Finding | Status |
|---|---|---|
| RLS | Enabled on every table in `public` and `private` | OK |
| Tables without policies | `organizations`, `conference_creation_requests`, `speaker_accounts`: no client access by design; reached only through security-definer functions (advisor INFO) | Intentional |
| Table grants | Content tables grant insert/update/delete to `authenticated`, but RLS limits writes to assigned administrators at aal2. Administrators can write `id`, `created_at`, `conference_id` columns; moving a row between conferences is blocked by triggers and composite foreign keys | Low risk, documented |
| Security-definer functions | All have `search_path = ''`; public RPCs are security-invoker wrappers granted only to `authenticated` | OK |
| `anon` execute | Only private helpers `asset_object_is_public`, `has_mfa`, `is_conference_admin`, `is_conference_published` (needed by public policies; they reveal nothing beyond the caller's own status) | OK |
| Administrator MFA | Previously any aal2 session at any age. **Phase 014:** aal2 plus an authenticator verification less than 8 hours old (JWT `amr`, malformed or missing claim refused) | Fixed (migration `20261210190000`) |
| Conference isolation | Composite conference-scoped foreign keys; suite 16 confirms administrators cannot read other people's agendas or profiles and attendees cannot reach administrator RPCs | OK |
| Registration reconciliation, directory consent, speaker links, creation authority | Covered by suites 05 to 15; unchanged | OK |
| Storage | Bucket `conference-assets` private, 25 MB, PNG/JPEG/WebP/PDF only; reads only through signed URLs for published, referenced files; uploads only to paths created by `admin_create_asset` | OK |
| Uploaded file contents | Previously checked only in the browser (bypassable). **Phase 014:** trusted server-side validation required before a file can be finalized or newly used | Fixed |
| Signed URL lifetime | Was 1 hour. **Phase 014:** 15 minutes, reused until 5 minutes before expiry, Storage `cacheControl` 900 s | Fixed |
| Audit events | Actor, action, entity id and minimal metadata; no file names, emails or contents in Phase 014 events | OK |
| Cascades | Deleting a conference cascades to its content and memberships; only trusted operators can delete conferences (no client grant) | OK |

Advisors on development (2026-12-10, before applying `20261210190000`): security INFO `rls_enabled_no_policy` ×3 (intentional), WARN leaked-password protection (passwords are not used; the setting needs the Pro plan, so the warning is accepted on Free); performance INFO unused indexes ×19 (foreign-key and lookup indexes on a small development dataset; keep). Re-run after the owner applies the migration.

## Trusted file validation
- Edge Function `validate-conference-asset` (Deno). Called by the administrator's browser after upload; it authenticates with the caller's own token and calls `admin_asset_validation_target`, which requires an assigned administrator at aal2 and returns the storage path from the database record (callers never supply paths).
- It compares the stored object's size with limits and the declared size before downloading, downloads with the caller's token, and inspects the bytes (`fileValidation.ts`): PNG chunk structure and CRCs, JPEG segments, WebP RIFF structure, dimensions up to 8,000 px, no animation, no trailing data in PNG/WebP; PDF structure, no encryption and no active content (JavaScript, launch actions, embedded files, forms submission, XFA, rich media), with compressed object streams inflated under a 16 MB budget.
- Only the service role can record the result (`service_record_asset_validation`), bound to the exact Storage object id; a replaced object needs a new check. `admin_finalize_asset` refuses files without a passing result, and server-measured dimensions replace those the browser declared.
- Limits kept: images 5 MB, documents 25 MB (a 25 MB PDF is inspected in about 0.4 s locally; Supabase Edge Functions allow 2 s CPU on Free; confirm on hosted).
- **Existing files:** the two development files became `legacy_unverified`: they stay visible where already used, but must pass "Check file" before being attached anywhere new. Revalidation: Admin > Files > Check file.
- **Malware scanning:** not implemented. No third-party scanning service is used. Residual risk: a structurally valid PNG/JPEG/WebP/PDF could still carry an exploit for a vulnerable viewer. Mitigations: only assigned administrators with MFA can upload; strict type allow-list; active PDF content rejected; files are served from the Supabase Storage origin (not the app origin) with signed, expiring links. Any future scanning service needs owner approval and a privacy review.

## Headers and Content Security Policy
Generated at build time (`deploy/securityHeadersPlugin.ts` → `dist/_headers`), specific to the build's Supabase URL and optional Turnstile:
- `default-src 'self'`; `script-src 'self'` (+ `https://challenges.cloudflare.com` with Turnstile); `style-src 'self' 'unsafe-inline'` (conference colors are applied as element styles); `img-src 'self' data: blob: <Supabase>`; `connect-src 'self' <Supabase>`; `frame-src 'none'` (or Turnstile); `worker-src 'self'`; `manifest-src 'self'`; `object-src 'none'`; `base-uri 'self'`; `form-action 'self'`; `frame-ancestors 'none'`; `upgrade-insecure-requests`.
- Also `X-Content-Type-Options: nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, restrictive `Permissions-Policy`, `Cross-Origin-Opener-Policy` and `Cross-Origin-Resource-Policy: same-origin`, HSTS one year (no preload), `X-Robots-Tag: noindex` unless `DEPLOY_ALLOW_INDEXING=true`.
- Verified in Chromium locally with the generated file. **Hosted verification pending** (owner step: open developer tools on the development site after deployment and confirm no CSP errors, including in administration and file uploads).
- Residual: `'unsafe-inline'` for styles only; removing it would need nonce support the static host does not provide.

## Injection review
- No `dangerouslySetInnerHTML`, `innerHTML`, `eval` or `new Function` in application code. React escapes all text.
- External links go through `safeHttpUrl` / `ExternalLink` (http and https only); the database also constrains every stored URL to http(s) (`private.is_http_url`, `is_registration_links`).
- Calendar export escapes iCalendar text (`escapeIcsText`).
- Registration imports are parsed in the browser and sent only as typed values to RPCs; nothing is evaluated.
- SQL: dynamic SQL only in migrations with `format('%I')` identifiers over fixed table lists; RPCs use parameters.
- Email template contains only the code variable.

## Dependencies and secrets
- `npm audit`: 0 vulnerabilities (all severities, including development dependencies), 2026-12-10. No forced upgrades.
- Git history (all branches) scanned for Supabase secret keys, JWT-shaped keys, Resend keys, private keys, database URLs with passwords and AWS keys: none found. Only `.env.example` (empty values) is tracked.
- Build output contains only the publishable key and Supabase URL. The strings `sb_secret_` and `service_role` appear only inside the supabase-js library's key-format detection.
- Publishable key and Supabase URL are public by design (protected by RLS). The secret key exists only in Supabase's Edge Function environment.

## Open items (owner or Phase 015)
1. Apply `20261210190000` on development (SQL Editor), deploy the Edge Function, run `ALL_SUITES.sql`, re-run advisors.
2. Hosted CSP and header verification on the development site.
3. ~~Enable Turnstile~~ Done on development 2026-12-11.
4. Leaked-password protection is a Pro-plan feature; the WARN is accepted on Free (no passwords are used) and can be switched on with Pro.
5. Production: separate Turnstile widget, Supabase URL in CSP, `ALLOWED_ORIGINS=https://meetcairn.app`.

## Phase 015A release review (2026-12-11)
Review of the Phase 014 conclusions for the release candidate. Read-only queries on development; no schema or authorization change since Phase 014, so the database suites were not re-run (Phase 014 result reused).
| Requirement | Evidence | Result |
|---|---|---|
| Administrator 8-hour MFA age is database-enforced | `private.has_mfa()` on development requires `aal2` and a TOTP/phone/WebAuthn `amr` timestamp newer than `private.admin_mfa_max_age()` (returns `08:00:00`); suite 16 | Confirmed |
| 30-minute inactivity lock is interface-only | `AdminSessionGuard` (interface); documented in AUTHENTICATION_CAPACITY.md and here; server option left to OWNER_DECISIONS.md | Confirmed, documented |
| Uploads cannot bypass trusted validation through direct API calls | Storage policies on development: insert only to paths created by `admin_create_asset` (pending), **no update policy** (an existing object cannot be overwritten), delete only for unused assets; `service_record_asset_validation` not executable by `anon` or `authenticated`; result bound to the Storage object id; `admin_finalize_asset` and new references require a pass | Confirmed |
| Edge Function verifies caller identity and authorization itself (gateway JWT verification off) | `index.ts`: refuses requests without a Bearer token, calls `admin_asset_validation_target` **with the caller's token** (PostgREST validates the JWT; the RPC requires an assigned administrator with current MFA) and only then uses the secret key, for the recording call only, with the path taken from the database | Confirmed |
| Pending or failed assets never become public | `private.asset_object_is_public` requires `status = 'ready'`, `validation_status` passed (or legacy and already referenced), a published conference and a published referencing record | Confirmed |
| Legacy unverified files have a controlled revalidation | Admin > Files > Check file (STORAGE.md). Development now has 3 assets, all `passed`, so none are legacy; a new production project starts with none | Confirmed |
| Signed file URLs are short-lived | `SIGNED_URL_SECONDS = 15 * 60` (`src/lib/assetUrls.ts`), Storage cache 900 s | Confirmed |
| No private attendee data in persistent offline caches | Service worker precaches build files only, no runtime caching; offline store holds public content; PWA browser check "saved-data privacy" (105 of 105 pass on the release candidate) | Confirmed |
| Registration reconciliation and manual revocation | No migration since Phase 014; suites 05, 07, 13 and the revocation-versus-import concurrency scenario passed then | Confirmed (reused) |
| Development and production credentials isolated | Development values only in `oes-dev` Preview environment; production variables empty; the Phase 015A build guard refuses a release build pointing at the development project; per-project `ALLOWED_ORIGINS`, Turnstile widgets and Supabase keys; no secrets in Git (Phase 014 scan) | Confirmed |

**PDF uploads without malware scanning (residual risk).** Accepted only by owner decision (OWNER_DECISIONS.md). A structurally valid PDF with no active content can still exploit a vulnerable PDF viewer on an attendee's device; the validator rejects JavaScript, launch actions, embedded files, form submission, XFA and rich media, but it cannot detect malicious fonts, images or parser exploits. Mitigations: only assigned administrators with current MFA can upload; uploads come from organizers' own trusted files; files are served from the Supabase Storage origin with expiring links and opened by the device's own viewer; PDFs can be avoided entirely in favor of links to official pages. No paid scanning service is introduced.

**Dependencies.** `npm audit` reports 0 vulnerabilities (2026-12-11). This is not a claim that no vulnerabilities exist: it covers only published advisories for the npm dependency tree, not application logic, Supabase or Cloudflare configuration. Minor updates are available (Vite, React Router, lucide-react and others); they are deliberately not applied during the feature freeze and are reviewed before production activation (PRODUCTION_ACTIVATION_RUNBOOK.md step 5).

**Classification.** No material unresolved security defect was found. Production blockers that are security-related: verification of headers, CSP, authentication and file validation on the production domain (runbook step 21), the production Turnstile widget and CAPTCHA enforcement (step 11), and the owner decisions on malware residual risk and administrator inactivity (OWNER_DECISIONS.md). Hosted CSP verification on development (PRODUCTION_READINESS.md A1) passed 2026-12-11.
