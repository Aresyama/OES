# Completion report: Phase 014, production hardening, official branding and operational readiness

Date: 2026-12-10. Branch: `development`. Commits: `03fc212` (A), `c2a4607` (B), `df28bca` and `2ebe0c7` (C), `14bc960` (D), `dc0eedf` (E), `01b6080` (F), and the Phase 014 (G) documentation commit.

## 1. Summary
Workstreams A to G are implemented and verified locally. The development site now installs as **Outdoor Economy Summit** with icons derived from the supplied artwork. Administrator verification expires after 8 hours, enforced in the database. The interface locks administration after 30 minutes idle. Uploaded files must pass a trusted server-side check before use. Signed links last 15 minutes. Turnstile protects sign-in and is enforced on development. Outage messages are clearer. Performance, accessibility, backup and restore, operations and privacy are documented with measured results. The owner completed the hosted rollout on 2026-12-10 and 11 (section 27): migration applied, all 16 database suites pass on development, Edge Function deployed, file checks passed, OES logo and colors set, Turnstile enforced, Auth settings verified, and iPhone install and offline passed. A screen-reader pass by an experienced user is still outstanding. Phase 015 was not started.

## 2. Workstreams
| Workstream | Status | Main documents |
|---|---|---|
| A. Branding | Done | BRANDING.md, PWA.md |
| B. Security review and hardening | Done; migration, suites and Edge Function verified on development | SECURITY_REVIEW.md, STORAGE.md |
| C. Authentication | Done; Turnstile enforced and Auth settings verified on development | AUTHENTICATION_CAPACITY.md, AUTHENTICATION.md |
| D. Performance and accessibility | Done (automated); owner screen-reader attempt inconclusive, experienced-user pass outstanding | PRODUCTION_READINESS.md, ACCESSIBILITY_REVIEW.md |
| E. Offline and installed app | Done; Android and iPhone accepted | PWA.md, OFFLINE.md |
| F. Operations, backup, demo readiness | Done (local rehearsal) | INFRASTRUCTURE_OPERATIONS.md, BACKUP_AND_RECOVERY.md, DEMONSTRATION_GUIDE.md |
| G. Privacy, production planning, verification | Done | PRIVACY_DATA_INVENTORY.md, PRODUCTION_DEPLOYMENT.md, PRODUCTION_READINESS.md |

## 3. Branding source and derived assets
The owner supplied a PNG, not the WebP the specification named. The PNG is treated as the master (2200×2200 RGB, SHA-256 `1c6e8e99…4e061a`) and stored unmodified at `branding/oes/source/oes-logo-california-master.png`. `scripts/derive-oes-brand-assets.py` derives the following by crop, pad and downscale only, never upscaling or redrawing: the full logo (1200 px PNG and WebP), a compact landscape symbol, icons at 192 and 512 px, a maskable 512 px icon (symbol inside the 80% safe circle, checked visually), a 180 px Apple touch icon, and favicons (32 px PNG; ICO with 16, 32 and 48 px). The project-files copy `branding/oes-logo-california.png` differs from the uploaded file; the upload was used.

## 4. Installed identity and update behavior
The installed brand is selected at build time with `VITE_INSTALL_BRAND`. The `development` branch uses `oes`; every other build uses the `meetcairn` platform brand, which is kept unchanged. The installed name is "Outdoor Economy Summit" and the short name is "OES". `id`, `start_url` and `scope` stay `/`, and the Phase 013 `crossorigin="use-credentials"` manifest fix is kept. Android and desktop Chrome update the name and icon on their own schedule. iOS keeps the original icon until the app is removed and added again (PWA.md). Packaged install icons and the conference logo uploaded in Settings are separate (BRANDING.md).

## 5. Brand colors and contrast
Recommended in-app OES colors: primary `#2E5445` (8.5:1 with white), secondary `#3F6E53` (5.9:1; the brighter artwork green `#4C8363` reaches only 4.4:1), accent `#F5AC2C` (decorative only), subtle `#E3EFE8` and background `#F9F1DD`. The Settings form now refuses colors that fail 4.5:1 contrast for their role. The prototype palette was updated. Development conference data was not changed: the owner applies these colors in Settings. Inter is kept. The fictional dates are unchanged.

## 6. Database authorization audit
The audit was read-only on development (SECURITY_REVIEW.md table):
- RLS is on everywhere.
- Three tables have no policies, by design.
- All security-definer functions pin `search_path`.
- `anon` can execute only four harmless private helpers.
- Table-level write grants are constrained by RLS and triggers.
- Isolation tests in suite 16 confirm that administrators cannot read other people's agendas or profiles, and that attendees and anonymous users cannot call administrator RPCs.

## 7. Administrator MFA age (server-enforced)
`private.has_mfa()` now requires aal2 **and** an authenticator verification in `amr` less than 8 hours old. A missing or malformed claim is refused. Suite 16 checks:
- 7h50 allowed
- 8h05 refused (RPC and policies)
- aal1 refused
- attendees unaffected

## 8. Trusted file validation
Migration `20261210190000` and Edge Function `validate-conference-asset` implement the check. The function authenticates as the caller, takes the path from the record, checks size before download, inspects the bytes, and records the result through a service-role-only function bound to the Storage object id. Finalizing, new references and signing require a pass. Existing files become `legacy_unverified`: they keep working where already used and must pass "Check file" before any new use. The two owner demonstration files are therefore not silently invalidated. Limits stay at 5 MB for images and 25 MB for PDFs; a 25 MB PDF is inspected in about 0.4 s locally. Tests:
- 8 validator tests: valid, malformed, misleading, polyglot, active PDF, decompression bomb, 25 MB timing
- 4 interface tests
- 48 database assertions
- the supplied OES logo files pass the validator

## 9. File safety and malware strategy
No malware scanning is implemented or claimed, and no file is sent to a third party. The residual risk and its mitigations are documented in SECURITY_REVIEW.md and STORAGE.md.

## 10. Signed URL lifetime
Signed links now last 15 minutes (previously 1 hour). They are reused in memory until 5 minutes before expiry, and Storage `cacheControl` is 900 s. Unit tests are updated.

## 11. Content Security Policy and headers
`_headers` is generated per build (`deploy/securityHeadersPlugin.ts`). It allows only the build's Supabase origin, adds Turnstile only when configured, blocks framing, sets `noindex` by default, applies HSTS, and gives correct caching for the worker and manifest. In Chromium with the generated headers applied there are no CSP violations on attendee, sign-in and administration pages, the service worker or the manifest. Hosted verification is an owner step.

## 12. Injection, dependency and secret review
- No raw HTML sinks.
- URLs are restricted to http(s) in both the interface and the database.
- iCalendar escaping is in place; SQL uses parameters and `%I` identifiers.
- `npm audit`: 0 vulnerabilities.
- Git history and build output contain no secrets. Only the publishable key and URL are in the bundle; `sb_secret_` appears only in supabase-js's key-format check.

## 13. Concurrency tests
`scripts/local-db/concurrency/run.sh` uses two genuine psql connections on a local scratch database (PostgreSQL 16.15, Supabase stand-ins; never the demonstration database). Scenarios:
- membership claims
- same idempotency key
- stale previews
- revocation versus import
- conflicting session edits
- `create_next_conference`

Result: **16 of 16 pass**.

## 14. Authentication settings inventory
The Supabase MCP connection cannot read Auth configuration, so AUTHENTICATION_CAPACITY.md lists the development values and proposed production values for the owner to confirm. On 2026-12-11 the owner's dashboard screenshots matched the documented development values: emails 25 per hour, token refreshes 150, verifications 30 and sign-ins 30 per 5 minutes (all per IP), 60-second minimum interval, OTP valid 600 seconds with 6 digits, IP forwarding off, secure email change on.

## 15. Turnstile
The frontend is ready: `CaptchaChallenge.tsx` handles loading, expiry with automatic renewal, failure with retry, and a blocked script. The token is single-use, Send stays disabled without it, and enforcement happens on the server through Supabase. It is enabled by `VITE_TURNSTILE_SITE_KEY`, and the secret stays in Supabase. The owner enablement order is in AUTHENTICATION_CAPACITY.md. Tests: 4. On 2026-12-11 the owner created the widget, the site key was placed in the Pages Preview environment (it had first been saved under Production and was moved), the challenge was confirmed on development, and Supabase CAPTCHA enforcement was turned on with sign-in verified.

## 16. Authentication capacity
Limits come from official Supabase and Resend pages, checked 2026-12-10. Resend Free (100 per day) cannot carry an opening day of 350 to 500 emails, so the proposal is Resend Pro (US$20) for the event month, with owner approval. Proposed event-window settings: 300 emails per hour and 150 sign-ins or verifications per 5 minutes. The document covers shared venue Wi-Fi mitigations and explains why IP forwarding is not used. No mass emails or accounts were created.

## 17. Administrator session policy
- Server: 8-hour verification age.
- Interface: 30-minute inactivity lock using a native modal dialog with the page made inert. Input is kept, Escape does not dismiss it, activity is shared across tabs through a timestamp, and warnings come 2 and 10 minutes ahead.
- Supabase session time-box and inactivity timeouts are not used, because they would also end attendee sessions. A server-side 30-minute limit is a Phase 015 option (requirement in AUTHENTICATION_CAPACITY.md).
- Tests: 4 interface tests and a browser check of the lock dialog.

## 18. Authentication and outage copy
- Separate messages for: invalid or expired code, the per-email limit, the per-network limit (with a mobile-data suggestion), CAPTCHA, offline and service unavailable.
- Conference pages say "Conference services are temporarily unavailable. Please try again shortly." when the device is online, and give connection advice when it is offline.
- Administration reports 5xx responses the same way and keeps typed input.

## 19. Performance
Measured with throttled Chromium on an event-sized fictional fixture (PRODUCTION_READINESS.md):
- First contentful paint 1.6 to 2.1 s and largest contentful paint 1.9 to 2.3 s on every page.
- Main JavaScript 219 KB gzip.
- A lazy split of signed-in pages was measured and reverted (DECISIONS 125).

## 20. Accessibility
- axe reports no violations on all attendee pages in jsdom and Chromium, all 19 administration screens, the lock dialog and the file badges.
- Touch targets are at least 44 px and there is no overflow.
- Manual TalkBack, VoiceOver and NVDA/Narrator procedures are written (ACCESSIBILITY_REVIEW.md). The owner tried TalkBack on 2026-12-11: content was read aloud, but the result is **inconclusive** because navigating with the screen reader was unfamiliar. A pass by an experienced screen-reader user is still needed.

## 21. Offline and service worker review
The PWA browser check passes **105 of 105** with the OES build. The shell cache holds only build files, including the brand files; there is no runtime caching and no private data. The iPhone procedure and the Android regression list are in PWA.md. **iPhone passed on 2026-12-11:** a tester's iPhone got the iPhone install steps, installed the app, passed Cloudflare Access and sign-in, and saved and launched offline in Airplane Mode.

## 22. Supabase pausing and infrastructure plan
There is no keep-alive traffic. Pause and resume steps and the behavior while paused are documented. The seasonal plan (Pro from preparation through the event, Resend Pro for the event month, about US$100 to US$120 per season) uses prices checked 2026-12-10. Nothing was purchased (INFRASTRUCTURE_OPERATIONS.md).

## 23. Backup and recovery
Database and Storage are backed up separately, with a production procedure using the CLI from the owner's computer and encrypted storage. A local rehearsal (`scripts/local-db/restore-rehearsal.sh`, synthetic data, PostgreSQL 16.15) dumped 428 KB in 0.16 s and restored in 0.47 s. **All 33 tables were identical** (row counts and content checksums), the migration history was restored, and **693 assertions passed** on the restored database. A hosted restore and a Storage restore were not rehearsed.

## 24. Migration reproducibility
The full chain of 21 migrations rebuilds from empty. The two empty Phase 010 placeholders are kept (DECISIONS 127). `APPLY_PHASE_014_MIGRATION.sql` was tested locally on a database at the Phase 013 state.

## 25. Privacy data inventory
PRIVACY_DATA_INVENTORY.md covers every personal data item (table, source, readers, purpose, end), on-device storage, processors and data not collected. It lists the decisions the institution and owner must make, including retention. No automatic deletion was added.

## 26. Verification results
| Check | Result |
|---|---|
| `npm run check` (typecheck, oxlint, Vitest, build) | 30 files, **476 tests pass**, no lint warnings; build succeeds (existing 500 kB chunk notice) |
| Database suites 01–16, local PostgreSQL 16 (migrations + seed) | **693 assertions, 0 failures** (16: 48) |
| Same via the SQL Editor bundle after the apply script, local | 16 rows, failed 0 |
| Database suites on development (owner, SQL Editor, 2026-12-10) | Migration `20261210190000` applied; **16 suites, 693 assertions, 0 failures** after two test fixes: suite 16 no longer deletes from `storage.objects` directly (hosted Storage forbids it; local stubs now mirror that), and suite 15 unlinks its own test link instead of the first listed one (dev holds the owner's real link) |
| Concurrency (two connections, local) | 16 of 16 |
| Restore rehearsal (local) | 33 tables identical; 693 assertions on the restore |
| `scripts/pwa-browser-check.mjs` (Chromium) | 105 of 105 |
| `scripts/admin-browser-check.mjs` (Chromium, 375 and 1280 px) | No problems |
| `scripts/perf-a11y-browser-check.mjs` (Chromium, CSP applied) | No axe, overflow or CSP problems |
| Advisors on development (after migration) | No new findings. Security: `rls_enabled_no_policy` INFO ×3 (intentional), leaked-password WARN (passwords unused). Performance: unused-index INFO ×18 (small dataset) |
| `npm audit` | 0 vulnerabilities |
| Edge Function on development (owner, 2026-12-10) | Deployed; both older files and the uploaded OES logo passed "Check file" |
| Turnstile on development (owner, 2026-12-11) | Challenge shown; Supabase enforcement on; sign-in works |
| Auth settings (owner screenshots, 2026-12-11) | Match AUTHENTICATION_CAPACITY.md development values |
| iPhone (tester, 2026-12-11) | Install, Access, sign-in and offline launch pass |
| Screen reader (owner TalkBack, 2026-12-11) | Inconclusive |

TypeScript database types were regenerated from development after the migration (`src/types/database.generated.ts`).

## 27. Owner actions, hosted acceptance and readiness
Files are in `/mnt/project-files/phase-014/` (README.md gives the order):
1. ~~Development SQL Editor: `APPLY_PHASE_014_MIGRATION.sql`, then `db-tests/ALL_SUITES.sql`~~ Done 2026-12-10: all 16 suites pass on dev.
2. Deploy Edge Function `validate-conference-asset` (files in `edge-function/`), with Verify JWT off and secret `ALLOWED_ORIGINS=https://development.oes-dev.pages.dev`. Done 2026-12-10.
3. Settings: upload `branding/oes-logo-full-1200.png` as the logo and set the recommended colors. Done 2026-12-10.
4. Optional: create the Turnstile widget and site key, redeploy, test, then enable CAPTCHA in Supabase. Done 2026-12-11.
5. Confirm the Auth settings against AUTHENTICATION_CAPACITY.md. Done 2026-12-11.

**Owner progress 2026-12-10 and 11:** steps 1 to 3 done. The Edge Function is deployed and works through the server path: the two older files passed "Check file", and the uploaded OES logo passed the server check. The recommended colors are set on `oes2027` (verified read-only on dev). Step 4 done 2026-12-11: Turnstile widget created, site key in the Pages Preview environment, Supabase CAPTCHA enforcement on, sign-in verified. Step 5 done 2026-12-11: dashboard screenshots match the documented development values (rate limits per IP, OTP 600 s and 6 digits, IP forwarding off). Screen reader: owner TalkBack attempt inconclusive; an experienced user's pass is recommended. **iPhone acceptance 2026-12-11:** a tester's iPhone got the iPhone install steps, installed the app, and passed Cloudflare Access and sign-in as expected; offline save and launch in Airplane Mode also worked as intended.

The remaining hosted acceptance tests (12 items) and the readiness classification are in PRODUCTION_READINESS.md. Overall: **ready for continued demonstration on development; not ready for production** until Phase 015 provisioning, institutional reviews, the opening-day email plan, a screen-reader pass by an experienced user, and retention decisions.

## 28. Deviations, limitations, Phase 013 reconciliation and production confirmation
- **Deviations:**
  - PNG master instead of WebP (section 3).
  - Signed links are 15 minutes rather than shorter, so pages do not re-sign constantly.
  - The inactivity lock is interface-only (section 17).
  - Auth settings could not be read by tool; the owner verified them from the dashboard instead.
  - Hosted CSP and Edge Function timing were not measured from this environment, because the container cannot reach `*.supabase.co` or the development site. The Edge Function works on development (owner), and the owner reported no blocked content on the hosted site, but a hosted CSP console check was not reported explicitly.
- **Phase 013 reconciliation:** sections 20 and 21 of COMPLETION_REPORT_PHASE_013.md now reflect the owner results in section 19. Android install, online and offline steps, speaker linking and the second-account Speaker badge passed. iPhone was not tested in Phase 013; it passed in Phase 014 (section 21). Steps 17, 18 and 21–23 were not reported separately and are listed again in the hosted tests.
- **Production confirmation:**
  - Production Supabase `azmszfrkufuforbgnpjn` stayed paused and was not resumed, accessed, queried, configured or migrated.
  - No production deployment was enabled, and `main` was not pushed or merged.
  - DNS, Cloudflare Access and deployment permissions were not changed. The only Pages change was moving `VITE_TURNSTILE_SITE_KEY` (a public site key) from the Production to the Preview environment and retrying the development deployment; Production variables are empty again.
  - No service was purchased or upgraded, and no new hosted project was created.
  - No real participant records were imported.
  - The development database was not reset, and the owner's test data was not modified; Phase 014 made only read-only queries on development.
  - No secrets appear in code, documentation or this report.
- **Recommendations for Phase 015:** production provisioning per PRODUCTION_DEPLOYMENT.md; a hosted restore rehearsal into a scratch project (with approval); optionally a server-side administrator inactivity limit; a screen-reader pass by an experienced user; and re-measuring performance on `meetcairn.app`.
