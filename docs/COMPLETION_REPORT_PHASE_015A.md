# Completion report: Phase 015A, final release preparation and seasonal readiness

Date: 2026-12-11. Branch: `development`. Feature freeze maintained. Production was not activated.

## 1. Release candidate identification
- **Release candidate:** `development` at commit `dc090e1` (application code, build configuration and release documentation). The following commit adds only this report. Previous verified deployment: `e3babd7` (Phase 014 final; Cloudflare Pages check passed).
- **Deployment:** pushing `development` triggers the `oes-dev` build. The Cloudflare Pages check result for the pushed head is recorded in the Phase 015A thread; it is not a production deployment.
- Inventory (migrations, schema version `20261210190000`, generated types, Edge Function, environment variable names, provider configuration, branding, service worker, trusted provisioning, known limitations): RELEASE_CANDIDATE.md.
- **Production build preparation verified locally, not deployed:** a production-shaped build (Cloudflare branch `main`, live mode, production Supabase URL, placeholder publishable and Turnstile keys, `VITE_INSTALL_BRAND=oes`) passed `scripts/verify-release-build.mjs`: OES installed name and icons, CSP naming only the production Supabase origin and Turnstile, no reference to the development project, no fictional prototype content, no secret-shaped strings, service worker build id present. No request was made to production.

## 2. Existing implementation and documentation reused
All Phase 014 implementation and verified results are reused unchanged: 693 database assertions in 16 suites on development, 16 concurrency checks, local restore rehearsal, Android and iPhone installation and offline acceptance, Turnstile enforcement, hosted file validation, OES branding. Existing documents were extended rather than rewritten: PRODUCTION_READINESS.md, SECURITY_REVIEW.md, BACKUP_AND_RECOVERY.md, DEMONSTRATION_GUIDE.md, ORGANIZER_GUIDE.md, AUTHENTICATION_CAPACITY.md, BRANDING.md, ARCHITECTURE.md, DEPLOYMENT.md, DEVELOPMENT_STATUS.md, DECISIONS.md (128 to 130), README.md. PRODUCTION_DEPLOYMENT.md now points to the runbook instead of duplicating it.

## 3. Outstanding acceptance testing status
The twelve Phase 014 items are consolidated in PRODUCTION_READINESS.md "Outstanding acceptance checklist":
- **Accepted and kept:** suites on development, Edge Function and file checks, logo and colors, Turnstile, Auth settings, Android and iPhone installation and offline, Phase 013 steps 1 to 16, 19 and 20.
- **Automated in this phase:** see section 13.
- **Owner results after the report:** A1 hosted CSP passed 2026-12-11 (owner: no CSP errors across the pages; screenshot of the `Content-Security-Policy` header shows only `'self'`, the development Supabase origin and `challenges.cloudflare.com`).
- **Owner results 2026-12-11 (continued):** A2 inactivity lock, A3 8-hour reauthentication, A5 file replacement and A6 speaker information copied into an unsaved draft passed.
- **A4 passed 2026-12-11:** an AI-generated PDF with an embedded "Content Credentials" attachment was refused (correct by policy); its printed copy passed. Owner kept the strict rule (DECISIONS 131).
- **Owner, one account (not yet done):** A7 pre-demonstration checklist.
- **Needs a second person, account or device (not yet done):** B1 two-account directory and email-consent withdrawal, B2 speaker-identification withdrawal, B3 speaker-account unlinking (on the second account's link, never the owner's), B4 account isolation on a shared device, B5 experienced screen-reader user.

None of these is represented as passed.

## 4. Defects corrected
1. **Silent fallback to the generic installed brand.** A production Pages build without `VITE_INSTALL_BRAND` would have installed as "MeetCairn" instead of "Outdoor Economy Summit". `deploy/releaseGuard.ts` now stops any Cloudflare Pages build of a branch other than `development` unless the brand, `VITE_APP_MODE=live`, the Supabase URL and publishable key are set, the URL is not the development project, and the sample-data and prototype flags are off. Regression tests: 4 (in `src/pwa/pwa.test.ts`). Checked by real builds: a `main`-branch build without the brand fails with the reason; with full configuration it succeeds; `development` builds are unaffected.
2. **Unreachable prototype code in live builds.** The sample dataset was already excluded, but the prototype banner text, "Preview time" control and demonstration identity remained as dead code in the live bundle. `prototypeEnabled` is now a build-time constant, so live builds drop them (main bundle about 2 KB smaller). Regression: `scripts/verify-release-build.mjs` refuses these strings; the prototype build still contains them; all prototype tests pass.

No authorization or database defect was found; no migration was needed.

**Owner-requested addition (2026-12-11):** a Privacy page. The published Conference information item with category "Privacy" appears at `/c/<slug>/privacy`, linked at the bottom of Help, and is left out of the information list (DECISIONS 132). Verified: `npm run check` 482 tests pass (2 new), PWA browser check 105 of 105, release build check passed.

## 5. Security release classification
SECURITY_REVIEW.md "Phase 015A release review": every requirement in the specification is confirmed (8-hour MFA age in the database, interface-only inactivity lock documented, no direct-API validation bypass, Edge Function checks the caller itself, pending or failed files never public, legacy revalidation procedure, 15-minute signed links, no private data in offline caches, reconciliation and revocation intact, credentials isolated). PDF residual risk without malware scanning is documented; no paid scanner was added. `npm audit` 0 vulnerabilities is not presented as proof of absence. **No material unresolved security defect.** Security-related production blockers: production-domain verification (runbook step 21), production Turnstile enforcement (step 11), owner decisions D12 and D13.

## 6. Demonstration readiness
The `oes2027` development conference remains the demonstration environment; no content, accounts, profile or agenda were changed (read-only queries only). DEMONSTRATION_GUIDE.md covers project pause and restoration, latest version verification (added: commit and `/sw.js` build id), OES branding (added), Android and iPhone installation, attendee and organizer sign-in, offline schedule, personal agenda, speaker linking, announcement publication and the synthetic DSE import preview. **Ready for demonstration** after the pre-demonstration checklist (A7).

## 7. Seasonal maintenance procedure
SEASONAL_MAINTENANCE.md: before the quiet period, during it (natural pausing, no keepalive, restore deadlines, account access), before demonstrations and before production activation (recheck prices and policies, billing, ownership, dependencies, reproducibility, backups).

## 8. Backup and recovery readiness
The Phase 014 local rehearsal is preserved. BACKUP_AND_RECOVERY.md now has the hosted procedure: database dump, Storage copy, manifest, provider configuration, approved encrypted destination, restore into a separately authorized scratch environment only, integrity queries for metadata and file association (including validation bound to Storage object ids), Auth and MFA limitations, verification before any production restoration. **No development backup was taken:** no approved destination exists and the only available path (the MCP connection) would route the owner's real test records through chat tools. **No hosted or production recovery rehearsal has occurred.**

## 9. Production activation runbook
PRODUCTION_ACTIVATION_RUNBOOK.md: 22 ordered steps, each with who, prerequisites, approval, verification and failure handling, plus section B (private preparation: organizer-only Cloudflare Access on the production domain, Supabase sign-ups off with operator-created organizer accounts, Draft conference, no participant data, documented removal and verification) and section C. Not executed.

## 10. Public launch checklist
PUBLIC_LAUNCH_CHECKLIST.md (Phase 015C), separate from infrastructure deployment; publication is manual and owner-approved.

## 11. Owner decision register
OWNER_DECISIONS.md: D1 to D16, each marked as needed before private preparation or before attendee onboarding. Institutional authorization is not assumed.

## 12. Remaining production blockers
Owner decisions recorded 2026-12-11 (OWNER_DECISIONS.md): dates June 9 to 11, 2027; preparation underway, with committees to use administration after next week's demonstration (so Phase 015B is likely needed around January); domain `oes.meetcairn.app`; billing; administrators; DSE mappings; retention; directory closure; backups; inactivity policy; indexing at launch.
Before private production preparation: Phase 015B approval, D15 confirmation that the app is not paid from a university account (D12 accepted 2026-12-11), and the single-role caveat in D5 (committee members with portal access can see registrations); then runbook steps 1 to 22.
Before attendee onboarding: D7 written OES agreement for participant data, D8 privacy notice approval (draft in PRIVACY_NOTICE_DRAFT.md), D14 and acceptance B5 (screen reader), opening-day email plan (D4), production backup coverage, outstanding acceptance items B1 to B4, and the public launch checklist.

## 13. Tests executed
| Check | Result |
|---|---|
| `npm run check` (typecheck, oxlint, Vitest, build) | 30 files, **480 tests pass** (476 plus 4 build-guard tests), no lint findings, build succeeds (existing 500 kB notice) |
| Release build check, production-shaped `main` build with OES brand | Passed (section 1) |
| Release guard, real builds | `main` without brand refused with reason; complete configuration builds; `development` builds unchanged |
| Development-shaped build through the release check | Correctly refused (sample-data labels present), as expected for a non-release build |
| `scripts/pwa-browser-check.mjs` (live OES build, Chromium) | **105 of 105** |
| `scripts/admin-browser-check.mjs` (Chromium, 375 and 1280 px) | No problems |
| Development migration history (Supabase MCP, read-only) | 21 versions, identical to the repository |
| Generated types vs development | Identical apart from the header comment |
| Advisors on development | Unchanged: security INFO ×3 (intentional), leaked-password WARN; performance unused-index INFO ×18 |
| Security release queries on development (read-only) | `has_mfa` 8-hour age, bucket configuration, storage policies (no update), service function privileges, asset states (3 passed) confirmed |
| `npm audit` | 0 vulnerabilities |
| Edge Function files | Project-files copy byte-identical to the repository |

Not re-run (no change to the database, authorization or Edge Function): database suites (693), concurrency (16), restore rehearsal, performance measurement. Not run: anything against production; hosted CSP (container cannot reach the development site).

## 14. Recommended stopping point
Stop development here. Next actions are the owner's: the outstanding acceptance items when convenient (A1 to A7 first; B items when the second account holder and an experienced screen-reader user are available), and the decisions in OWNER_DECISIONS.md. Let development pause naturally between demonstrations (SEASONAL_MAINTENANCE.md). Begin Phase 015B only with explicit owner approval, roughly three months before the June 2027 event.

## 15. Production remains paused and untouched
Production Supabase `azmszfrkufuforbgnpjn` was not resumed, accessed, queried, configured or migrated. `main` was not pushed or merged. No production deployment was enabled. DNS, Cloudflare Access and Pages settings were not changed. Development was not reset; only read-only queries were run on it; no real participant records were imported; no keepalive traffic was generated. The production Supabase URL appears only as a public value in a local test build that was deleted and never deployed.

## 16. No services purchased or upgraded
No service was purchased, upgraded or created. No paid scanning or other service was introduced.
