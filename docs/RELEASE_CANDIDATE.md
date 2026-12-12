# Release candidate: Outdoor Economy Summit 2027 (Phase 015A, updated Phase 015A.1)

The release candidate is the head of `development` at the end of Phase 015A. Its commit hash, deployment result and test results are recorded in COMPLETION_REPORT_PHASE_015A.md section 1. The previous verified deployment was `e3babd7` (Phase 014 final, Cloudflare Pages check passed 2026-12-11). **Phase 015A.1 update (2026-12-12):** the release candidate is now the head of `development` after Phase 015A.1 (Saved People and private networking notes, an approved exception to the feature freeze); commit and results in COMPLETION_REPORT_PHASE_015A_1.md. Nothing here is deployed to production; production activation is Phase 015B (PRODUCTION_ACTIVATION_RUNBOOK.md).

## 1. Application
| Item | Value |
|---|---|
| Repository and branch | `aresyama/OES`, `development` (never `main` without explicit approval) |
| Package | `conferenceapp` 0.0.0 (version is the Git commit) |
| Stack | React 19, React Router 8, Vite, Tailwind CSS 4, supabase-js 2.120 (package-lock.json pins exact versions) |
| Reproducible install | `npm ci` from `package-lock.json`, Node 22 |
| Build | `npm run build` with the environment variables in section 4 |
| Release check | `node scripts/verify-release-build.mjs --brand oes --supabase-url <production URL>` after the build (section 6) |

## 2. Database
| Item | Value |
|---|---|
| Migrations | 22 files in `supabase/migrations/`, from `20261201232132_core_organizations_conferences` to `20261212170000_phase015a1_saved_contacts` (Phase 015A.1) |
| Schema version | `20261212170000` (latest recorded migration) |
| Development history | Matches the repository: the same 22 versions are recorded on `njrhqkhmeipbuqptesyx` (checked 2026-12-12 with Supabase MCP `list_migrations`, after the owner applied `20261212170000`) |
| Placeholders | `20261209180603` and `20261209185615` are empty Phase 010 placeholders; they stay (BACKUP_AND_RECOVERY.md, DECISIONS 127) |
| Generated types | `src/types/database.generated.ts`, regenerated from development on 2026-12-12 after `20261212170000` (identical apart from the header comment) |
| Tests | `supabase/tests/01` to `17` (802 assertions; suite 17 is Saved People); bundle `scripts/bundle-all-db-tests.mjs` → `ALL_SUITES.sql` (rolled back, leaves no data) |
| Seed | `supabase/seeds/development.sql`: fictional, **development only, never applied to production** |
| Advisors on development (2026-12-12) | Security: `rls_enabled_no_policy` INFO ×4 (intentional: `organizations`, `conference_creation_requests`, `speaker_accounts`, `saved_contacts`), leaked-password WARN (no passwords used). Performance: unused-index INFO ×13 |

## 3. Supabase components outside the database
| Item | Requirement |
|---|---|
| Edge Function | `validate-conference-asset` (`supabase/functions/validate-conference-asset/index.ts`, `fileValidation.ts`), deployed with **Verify JWT off** (the function checks the caller itself). Secret `ALLOWED_ORIGINS` = the site origin(s), comma-separated. The platform supplies the URL and keys. The copy in project files `phase-014/edge-function/` is byte-identical to the repository |
| Storage | Bucket `conference-assets`: private, 25 MB, PNG/JPEG/WebP/PDF (created by migrations; verified on development 2026-12-11) |
| Email template | `supabase/templates/verification-code.html` for Magic link and Confirm signup |
| Auth settings | AUTHENTICATION_CAPACITY.md "Settings inventory and proposed production values" (OTP 6 digits, 600 s, 60 s interval, TOTP MFA on, CAPTCHA, rate limits, Site URL, custom SMTP) |

## 4. Environment variables (names only; values never recorded here)
Cloudflare Pages, build environment of the deploying project. All are public build values; **no secret is ever a `VITE_` variable**.
| Variable | Development (`oes-dev`, Preview environment) | Production (new Pages project) |
|---|---|---|
| `VITE_APP_MODE` | `live` | `live` (required) |
| `VITE_SUPABASE_URL` | development project URL | production project URL (required; the build refuses the development URL) |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | development publishable key | production publishable key (required) |
| `VITE_INSTALL_BRAND` | `oes` (set automatically for the `development` branch) | `oes` (required explicitly) |
| `VITE_TURNSTILE_SITE_KEY` | "OES Development" widget site key | production widget site key |
| `DEPLOY_ALLOW_INDEXING` | unset (noindex) | unset until public launch (owner decision) |
| `VITE_SAMPLE_DATA_NOTICE`, `VITE_ENABLE_PROTOTYPE_TOOLS` | set automatically on `development` | must be unset (the build refuses `true`) |
| `VITE_SERVICE_WORKER` | unset | unset; `off` only for an emergency rollback (PWA.md) |

Secrets live only with their provider: Supabase secret key and database password (Supabase), Edge Function secrets (Supabase), Turnstile secret (Supabase CAPTCHA settings), Resend API key (Supabase SMTP settings), Cloudflare credentials (owner account).

**Build guard (Phase 015A):** a Cloudflare Pages build of any branch other than `development` stops with an error unless `VITE_INSTALL_BRAND`, `VITE_APP_MODE=live`, the Supabase URL and publishable key are set, the URL is not the development project, and the sample-data and prototype flags are off (`deploy/releaseGuard.ts`). A production build therefore cannot fall back silently to the generic MeetCairn installed brand or to development data.

## 5. Provider configuration
| Provider | Development (exists) | Production (Phase 015B) |
|---|---|---|
| Supabase | `oes2027-dev` (`njrhqkhmeipbuqptesyx`), Free | `azmszfrkufuforbgnpjn`, paused, untouched |
| Cloudflare Pages | `oes-dev`, branch `development` only, production deployments off | new project, production branch `main` |
| Cloudflare Access | protects the whole development site | preparation-stage organizer allowlist, removed at launch (PRODUCTION_ACTIVATION_RUNBOOK.md section B) |
| Turnstile | widget "OES Development", enforced | separate production widget |
| Resend | `auth.meetcairn.app` sender, Free | same domain; plan per OWNER_DECISIONS.md |
| DNS | none | production domain (owner decision) |

## 6. Branding assets
- Master: `branding/oes/source/oes-logo-california-master.png` (2200×2200, SHA-256 `1c6e8e99…4e061a`), never modified. Derived files: `branding/oes/icons/` (192, 512, maskable 512, Apple touch, favicons) and `branding/oes/logos/` (full logo 1200 px PNG and WebP, symbol), by `scripts/derive-oes-brand-assets.py`.
- Installed name "Outdoor Economy Summit", short name "OES", theme `#2e5445`, background `#f9f1dc` (`branding/oes/brand.json`).
- In-app conference logo and colors are conference data set in Admin > Settings (BRANDING.md); production needs them set again on the real conference.
- Project files keep a copy of the owner upload (`branding/oes-logo-california.png`) and the derived logos (`phase-014/branding/`).

## 7. Service worker
`dist/sw.js` carries a `BUILD_ID` hashed from the shell file names and brand files; it changes on every build whose output changes and depends on the build's environment values. To identify the version a device or site runs: open `/sw.js` on that site and read `const BUILD_ID`. The release check prints it for a local build. Example: a local production-shaped build of the release candidate (production URL, placeholder key, OES brand, placeholder Turnstile key) gave `2d5b5505f98752f7`; the real production build will differ because its key differs.

## 8. Trusted provisioning (not done by the app)
Done by a trusted operator in the Supabase SQL Editor with the owner's confirmation:
- First administrator assignment for a conference (AUTHENTICATION.md "First administrator provisioning").
- Conference-creation authority (CONFERENCE_LIFECYCLE.md section 7; `phase-012/GRANT_CREATION_AUTHORITY.sql` pattern).
- Deploying the Edge Function and its secret, Auth settings, SMTP, CAPTCHA.
- During private preparation, creating organizer Auth accounts while sign-ups are off (PRODUCTION_ACTIVATION_RUNBOOK.md section B).

## 9. Known limitations
- Administrator 30-minute inactivity lock is interface-only; the database enforces the 8-hour MFA age (SECURITY_REVIEW.md).
- No malware scanning of uploads; structural validation only (SECURITY_REVIEW.md, residual risk).
- No automatic data deletion; retention is a decision (OWNER_DECISIONS.md).
- Offline information is public content only; private pages (including Saved People and notes) need a connection.
- Saved People: an attendee who becomes ineligible outside the registration (sign-in email changed or unconfirmed) is hidden from others' Saved People at once, but their entries are deleted only when the registration or membership is revoked or the listing ends (COMPLETION_REPORT_PHASE_015A_1.md section 14).
- iOS keeps an old home-screen icon until the app is removed and added again.
- Free Resend cannot carry opening day (AUTHENTICATION_CAPACITY.md).
- Hosted restore not rehearsed; local rehearsal only (BACKUP_AND_RECOVERY.md).
- Screen-reader acceptance by an experienced user outstanding (PRODUCTION_READINESS.md).
- Main JavaScript chunk above Vite's 500 kB notice (measured acceptable, PRODUCTION_READINESS.md).

## 10. Test results for this release candidate
Phase 015A.1 results (802 database assertions on development, 22 concurrency checks, 509 frontend tests, Saved People browser check) are in COMPLETION_REPORT_PHASE_015A_1.md section 10. Phase 015A results are in COMPLETION_REPORT_PHASE_015A.md section 13. Reused results for unchanged components (Phase 014): 693 database assertions in 16 suites on development, 16 concurrency checks, local restore rehearsal, Android and iPhone installation and offline acceptance, Turnstile enforcement and hosted file validation on development.
