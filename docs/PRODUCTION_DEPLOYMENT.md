# Production deployment checklist (for Phase 015)

Nothing here was done in Phase 014. Production Supabase (`azmszfrkufuforbgnpjn`) is paused and untouched, `main` was not pushed, DNS was not changed. Each step below needs the owner's approval in Phase 015; steps marked **(paid)** or **(institution)** need procurement or university review first.

## 0. Prerequisites
- [ ] University reviews: hosting, privacy (PRIVACY_DATA_INVENTORY.md), accessibility (ACCESSIBILITY_REVIEW.md), security (SECURITY_REVIEW.md), procurement for paid plans **(institution)**.
- [ ] Owner decisions: seasonal plan and purchases (INFRASTRUCTURE_OPERATIONS.md) **(paid)**, data retention, privacy notice text, who operates backups.
- [ ] Phase 014 owner steps done and accepted on development (COMPLETION_REPORT_PHASE_014.md, owner actions).

## 1. Supabase production project
- [ ] Resume the paused project (Dashboard > Resume project); confirm region and Postgres version.
- [ ] Upgrade to Pro for the season **(paid)**, so it is never paused and has daily backups.
- [ ] Apply all migrations from the repository in order (`supabase db push` from the owner's computer linked to the production project, or a reviewed SQL Editor script); confirm `supabase_migrations.schema_migrations` lists every version, including the two empty Phase 010 placeholders. **Never apply `supabase/seeds/development.sql`.**
- [ ] Run `ALL_SUITES.sql` (rolled back; it leaves no data) and the security and performance advisors.
- [ ] Storage: bucket `conference-assets` private, 25 MB limit, PNG/JPEG/WebP/PDF (created by migrations; verify).
- [ ] Edge Function `validate-conference-asset` deployed with JWT verification off and secret `ALLOWED_ORIGINS=https://meetcairn.app`.
- [ ] Generate production TypeScript types only if the schema differs from development (it should not).

## 2. Authentication (Dashboard > Authentication)
- [ ] Email provider on, OTP length 6, expiry 600 s, interval 60 s; template `supabase/templates/verification-code.html` for Magic link and Confirm signup.
- [ ] Custom SMTP (Resend, verified domain `auth.meetcairn.app`, tracking off); Resend Pro for the event month **(paid)**.
- [ ] Rate limits per AUTHENTICATION_CAPACITY.md (emails 300 per hour and sign-ins/verifications 150 per 5 minutes for the event window).
- [ ] Site URL `https://meetcairn.app`; redirect URLs only that origin.
- [ ] MFA: TOTP on; leaked-password protection on (harmless).
- [ ] Turnstile: production widget for `meetcairn.app`; site key in the Pages production environment; secret in Supabase CAPTCHA settings; enable enforcement only after the deployed site shows the challenge.

## 3. Cloudflare Pages (new production project; never enable production on `oes-dev`)
- [ ] New Pages project connected to `aresyama/OES`, production branch `main`, automatic deployments only after review.
- [ ] Production environment variables (public values only): `VITE_APP_MODE=live`, `VITE_SUPABASE_URL=https://azmszfrkufuforbgnpjn.supabase.co`, `VITE_SUPABASE_PUBLISHABLE_KEY` (production publishable key), `VITE_INSTALL_BRAND` (`meetcairn` for the platform domain, or `oes` if the owner decides the installed app is OES-branded), `VITE_TURNSTILE_SITE_KEY`, `DEPLOY_ALLOW_INDEXING` (owner decision; default off). Never a secret key.
- [ ] Custom domain `meetcairn.app` **(DNS change, owner)**; HTTPS certificate active; HSTS already sent by `_headers`.
- [ ] Merge `development` into `main` only with explicit approval.

## 4. Verification on the production domain
- [ ] Headers: CSP allows only the production Supabase origin and Turnstile; no CSP errors in the console on attendee, sign-in and administration pages, including a file upload.
- [ ] Sign-in with a real address; email arrives from `auth.meetcairn.app`; Turnstile passes.
- [ ] First administrator assignment (trusted operator, AUTHENTICATION.md "First administrator provisioning"), MFA enrollment, 8-hour and 30-minute behavior.
- [ ] Create the real conference (official dates, contacts and links from the owner; nothing invented), upload the OES logo, set brand colors (BRANDING.md), publish.
- [ ] Import real registrations only after authorization and the privacy review **(institution)**.
- [ ] PWA: install on Android and iPhone (PWA.md procedures), offline save and launch.
- [ ] Performance re-measure on the production domain (PRODUCTION_READINESS.md).
- [ ] Backup: first logical dump and Storage download (BACKUP_AND_RECOVERY.md); hosted restore rehearsal into a scratch project if approved.

## 5. Event operations
- Freeze deployments during the event days; monitor Auth 429s, Resend volume and database load (INFRASTRUCTURE_OPERATIONS.md).
- Rollback: redeploy the previous Pages deployment from the dashboard; service worker rollback with `VITE_SERVICE_WORKER=off` (PWA.md).
