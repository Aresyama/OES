# Development Status

**Current phase:** 015A.1, Saved People and private networking notes (approved exception to the feature freeze): complete on `development` (2026-12-12), owner acceptance pending (COMPLETION_REPORT_PHASE_015A_1.md). Phase 015A, final release preparation and seasonal readiness, complete on `development` (2026-12-11). Feature freeze continues. Release candidate, outstanding acceptance, security release review, seasonal maintenance, backup readiness, production activation runbook, public launch checklist and owner decisions: COMPLETION_REPORT_PHASE_015A.md. Production is paused and untouched. Do not start Phase 015B without explicit owner approval.

## Phase 015A.1 (2026-12-12, `a66eed4`, Cloudflare Pages passed)
- Migration `20261212170000_phase015a1_saved_contacts` (table `saved_contacts`, five trusted functions, `my_conference_data` adds `saved_contact_count`, unique directory listing per profile). Applied on dev by the owner via SQL Editor; types regenerated from dev; advisors: `rls_enabled_no_policy` INFO for `saved_contacts` (intentional), no other new findings.
- Attendees page tabs All Attendees / Saved People, star on cards and profile pages, private note editor with conflict handling and unsaved-changes protection, Help section, "Clear saved people and notes" in Your conference data.
- Tests: suite 17 (109 assertions); suites 01–17 802 assertions locally and on dev (owner ran ALL_SUITES.sql); concurrency checks 22 of 22; `npm run check` 509 tests; `scripts/saved-people-browser-check.mjs` (save, note, search, axe at 390/1280/320 px with 200% text, storage inspection, offline launch).

## Phase 015A (2026-12-11)
- Release candidate inventory: RELEASE_CANDIDATE.md (development migrations, types and advisors re-checked; Edge Function copy matches the repository).
- Defect fixed: a hosted production build without `VITE_INSTALL_BRAND` would have fallen back to the generic MeetCairn installed brand. Cloudflare Pages builds of any branch other than `development` now refuse incomplete or development configuration (`deploy/releaseGuard.ts`, 4 tests). Live builds also no longer carry unreachable prototype labels (`prototypeConfig.ts` folds at build time). `scripts/verify-release-build.mjs` checks a finished build.
- Privacy page (owner request): `/c/:slug/privacy` shows the published information item with category "Privacy", linked from Help (2 tests); draft text in PRIVACY_NOTICE_DRAFT.md.
- Docs: PRODUCTION_READINESS.md (outstanding acceptance checklist A1–A7, B1–B5), SECURITY_REVIEW.md (release review), BACKUP_AND_RECOVERY.md (hosted recovery procedure), new SEASONAL_MAINTENANCE.md, PRODUCTION_ACTIVATION_RUNBOOK.md (replaces PRODUCTION_DEPLOYMENT.md), PUBLIC_LAUNCH_CHECKLIST.md, OWNER_DECISIONS.md; DEMONSTRATION_GUIDE version and branding checks.

## Phase 014 (2026-12-10)
- A (branding, `03fc212`): supplied OES PNG kept unmodified as master; derived logos and install icons (`scripts/derive-oes-brand-assets.py`); build-time install brand (`VITE_INSTALL_BRAND`, `oes` on the `development` branch, MeetCairn default); generated `_headers` with environment-specific CSP; brand color contrast checks in Settings. Docs: BRANDING.md.
- B (security, `c2a4607`): migration `20261210190000_phase014_security_hardening` (8-hour administrator MFA age; trusted server-side file validation states), Edge Function `validate-conference-asset`, suite 16 (48 assertions), 15-minute signed URLs, two-connection concurrency checks on local PostgreSQL 16 (16 of 16 pass). Not yet applied on dev.
- C (authentication, `df28bca`): optional Turnstile check for code requests, clearer rate-limit, CAPTCHA, offline and outage copy, administrator 30-minute inactivity lock and 8-hour re-verification prompt. Docs: AUTHENTICATION_CAPACITY.md.
- D (performance and accessibility, `14bc960`): `scripts/perf-a11y-browser-check.mjs` (throttled Chromium, generated CSP applied, 250-listing fixture): all pages paint in under 2.5 s, no axe or CSP violations; a lazy split of signed-in pages was measured and reverted. Admin browser check extended to the lock dialog and file check badges. Docs: ACCESSIBILITY_REVIEW.md, PRODUCTION_READINESS.md (performance).
- E (offline and installed app): PWA browser check 105 of 105 with OES branding; PWA.md updated for brand-driven identity, icon update behavior, iPhone and Android procedures. Outage handling: conference pages say "Conference services are temporarily unavailable. Please try again shortly." when online and connection advice when offline; administration reports server errors (5xx) the same way.
- G (readiness): SECURITY_REVIEW.md, PRIVACY_DATA_INVENTORY.md, PRODUCTION_DEPLOYMENT.md, PRODUCTION_READINESS.md (classification and 12 remaining hosted tests), STORAGE/ORGANIZER_GUIDE/ARCHITECTURE/DECISIONS updated, Phase 013 report sections 20–21 reconciled, COMPLETION_REPORT_PHASE_014.md. `npm run check` 476 tests; suites 01–16 693 assertions locally; advisors unchanged before the migration.
- F (operations): INFRASTRUCTURE_OPERATIONS.md (pause/resume without keep-alive, seasonal plan with checked prices), BACKUP_AND_RECOVERY.md with a local dump/restore rehearsal (`scripts/local-db/restore-rehearsal.sh`: 33 tables identical, 693 assertions pass on the restore), placeholder migrations kept, DEMONSTRATION_GUIDE pre-demonstration checklist.

## Phase 013 (2026-12-10)
- Stage A (PWA): MeetCairn manifest (id and start `/`, standalone, icons 192/512/maskable, Apple touch icon), custom service worker from `pwa/` (explicit precache of this build's shell, no runtime caching, Supabase and non-GET never intercepted), install page with prompt and platform steps, update banner held back by unsaved work, rollback with `VITE_SERVICE_WORKER=off`. Docs: PWA.md.
- Stage B (offline): saved public snapshot per conference in IndexedDB (anonymous public client, no file URLs, validated, 7-day limit, 2 MB), offline cold launch with "You're offline" notice and reconnect, online-required states for private pages, no agenda changes offline, snapshot removed when the conference is no longer public. Docs: OFFLINE.md.
- Stage C (speakers): migration `20261210010000_phase013_speaker_accounts` (applied on dev by the owner via SQL Editor; types regenerated; advisors: intentional `rls_enabled_no_policy` INFO for `speaker_accounts`, existing leaked-password WARN, unused-index INFO). Admin linking in the speaker editor, My Presentations, speaker section in My profile (copy to draft, directory speaker consent), directory Speaker badge. Docs: SPEAKER_IDENTITY.md.
- Stage D: `npm run check` 29 files, 439 tests. Database suites 01–15: 645 assertions on local PostgreSQL 16 and on dev (owner ran ALL_SUITES.sql, all passed; new suite 15: 99). Real-browser check `scripts/pwa-browser-check.mjs` (Chromium, 390 and 1280 px): installability, Cache Storage and IndexedDB inspection, offline cold launch, reconnect, update and cache replacement, axe. Details: COMPLETION_REPORT_PHASE_013.md.
- Not done without owner approval: linking the owner's account to a speaker, approving a second eligible development account.

## Phase 012 (2026-12-09)
- Migration `20261209230000_phase012_conference_lifecycle`: conference-creation authority (`conference_creators`), idempotent atomic `create_next_conference`, `conferences.directory_open` enforced in the directory policy, revocation resets directory participation, `my_conference_data`. Applied on dev by the owner 2026-12-09; types regenerated from dev; advisors show no new findings.
- Admin: conference list with dates and status, keyed conference layout, lifecycle consequences before publish / return to draft / archive, directory open/close, Create next conference wizard (`settings/create-next`). Attendee: directory closed message; `/account/data` for owner cleanup after access ends.
- Tests: `npm run check` 25 files, 391 tests. Database suites 01–14 on local PostgreSQL 16: 546 assertions pass (new suite 14: 98). On dev: suites 01–14 pass (546 assertions; 01 and 13 made independent of dev data counts). Details and acceptance steps: COMPLETION_REPORT_PHASE_012.md. Docs: CONFERENCE_LIFECYCLE.md, DEMONSTRATION_GUIDE.md.
- No creation authority granted and no separate demonstration conference created (owner decisions).

## Phase 010 (2026-12-09)
- Migrations `20261209190000_phase010_admin_content_schema`, `20261209190100_phase010_conference_assets`, `20261209190200_phase010_registration_management` applied to the development project by the owner in the SQL Editor (the Supabase tool's confirmation prompt cannot be answered here; the script ran in one transaction and recorded the versions). `20261209193934_phase010_conference_logo_fk_index` applied through the Supabase tool. Two empty placeholder migrations (20261209180603, 20261209185615) were recorded on dev by mistake; matching files keep the history aligned. Types regenerated.
- Database suites on the development project, all passing: 01: 29, 02: 20, 03: 16, 04: 28, 05: 38, 06: 26, 07: 45, 08: 9, 09: 38, 10: 27, 11: 54, 12: 51, 13: 67 (owner ran the combined script in the SQL Editor; suite 04 rescoped to synthetic accounts after a real dev listing made three assertions fail, then re-run). Advisors: no new security findings; the performance foreign-key finding fixed; unused-index INFO only.
- Administration interface under `/admin/c/:slug` (lazy-loaded): overview (metrics, quick actions, latest import) and readiness, settings, schedule and session editor, program setup, speakers, locations, announcements, resources, sponsors, information, files, draft preview, activity, attendees, import wizard and history. Docs: ADMINISTRATION.md, STORAGE.md, REGISTRATION_IMPORTS.md, ORGANIZER_GUIDE.md.
- Attendee app: uploaded files delivered through 1-hour signed URLs; additional registration links on Home.
- `npm run check`: 23 files, 370 tests. Browser checks (live build, intercepted Supabase, 375 and 1280 px, 17 admin screens): 0 axe violations, no horizontal scrolling, no console errors, touch targets at least 44 px.

- Owner acceptance run (2026-12-09): 24 steps; defects fixed: uploaded speaker photographs were signed but not rendered in the attendee app (now shown, initials on load failure); clearer draft-announcement wording after schedule changes. All 24 acceptance steps passed (step 22 re-run with the exact revoked address).
- Hosted development site deployed from `development` (Cloudflare Pages check passed). Organizer acceptance on the hosted site is pending (checklist in the completion report). The Phase 008 two-account directory test still needs a second eligible development account.

## Phase 009 (2026-12-05)
- Directory privacy: a failed directory or detail refresh hides earlier listings immediately (Retry); they return only after a successful load. Replaces the Phase 008 5-minute stale window.
- Migration `20261205212238_disable_profile_photos_renew_email_consent` (development only): `photo_url` not client-writable on profiles nor readable in the directory; changing or clearing the contact email turns email sharing off until consented again.
- My Profile: email-change notice, withdrawal never blocked by unrelated unsaved edits, in-app unsaved-changes dialog (sign-out and account switches never blocked).
- Announcements: two urgent notices on Home plus View all, not-an-emergency-service note, expiry and refresh on details. Resources: all database kinds, availability labels, valid links only, conference evaluation URL. Help rewritten for implemented features; organizer contact only when configured. Prototype wording removed from live screens.
- Database suites 01 to 04 and 06 to 10 pass on the development project (new suite 10: 27). Suite 05 (37 assertions, now count-independent): 37/37, run by the owner in the SQL editor. Advisors: no new findings.
- `npm run check`: 21 files, 319 tests. Browser checks (Playwright + axe, 390 and 1280 px): 0 violations, no horizontal scrolling, no console errors. Details: COMPLETION_REPORT_PHASE_009.md.

## Phase 008 (2026-12-05)
- Live My Profile backed by `attendee_profiles` (create, edit with explicit Save changes sending only changed fields, delete), separate directory and contact-email consent controls, publish confirmation with visible-field preview, restricted owner cleanup after revocation.
- Live attendee directory from the `attendee_directory` projection (approved columns only), search, interest filter, detail routes revalidated on open, in-memory only, 60 s refresh while open, eligibility re-confirmed on every load, results cleared on lost or uncertain access (Phase 009: hidden immediately when a refresh fails).
- Optional onboarding invitation after membership verification when no profile exists. Interest suggestions in `src/content/profileInterests.ts`.
- Migration `20261205203052_email_consent_requires_directory` (development only): email sharing turns off whenever directory participation is off or the contact email is cleared, so rejoining never restores it.
- Database tests: new suite 09 (37 assertions). All suites pass on the development project: 01 to 04 and 06 to 09 through the Supabase tool; 05 run by the owner in the SQL editor (33/35, the 2 failures were exact counts affected by an existing development registration; assertions rewritten to be data-independent). Advisors: no new findings.
- `npm run check`: 20 files, 304 tests. Browser checks (Playwright + axe, mobile and desktop, synthetic rows): 0 violations, no horizontal scrolling, no console errors. Details: COMPLETION_REPORT_PHASE_008.md.

## Phase 007 (2026-12-05)
- Live My Agenda backed by `agenda_entries`: add/remove with optimistic updates and rollback, pending states, cross-device refresh, owner cleanup after revocation, unavailable-entry handling, conflicts, export, Home next session.
- Guest save requests complete after sign-in and membership verification, with re-checks.
- Migration `20261205183304_agenda_excludes_canceled_sessions` (development only): canceled sessions cannot be newly saved through the Data API.
- Database tests: suites 01 to 04, 06, 07 and the new 08 pass on the development project (suite 05 could not be run through the tool this time; it does not touch agendas). Advisors: no new findings.
- `npm run check`: 17 files, 266 tests. Browser checks (Playwright + axe, mobile and desktop): 0 violations, no horizontal scrolling. Details: COMPLETION_REPORT_PHASE_007.md.

## Phase 006 (2026-12-05)
- Live data source shows published content only (also for administrators), with configurable session types and tracks, schedule status (scheduled, rescheduled, canceled), venue location details and safe external links.
- Public content refresh: 60 s polling while visible, return-to-tab, reconnect and manual refresh; stale-content banner with last update time and retry; late responses from another conference or user ignored.
- Canceled sessions stay listed with labels and are excluded from recommendations, overlap warnings and calendar export.
- No database changes. `npm run check`: 15 files, 232 tests. Browser checks (Playwright + axe, mobile 390px and desktop 1280px, synthetic rows): no violations, no horizontal scrolling. Details: COMPLETION_REPORT_PHASE_006.md.

## Phase 005 (2026-12-04)
- Migrations `20261205012621_membership_verification` and `20261205013141_rpc_invoker_wrappers` (development project only): identity-bound eligibility, `verify_conference_membership`, `withdraw_directory_consent`.
- Database tests: 7 suites, 199 assertions passing (new suite 07: 45). Advisors: security INFO only (intentional), performance unused-index INFO only.
- Frontend: app modes, live data source and mappers, Supabase Auth provider, email-code sign-in, membership result and account dialogs, `/admin` with TOTP MFA, MeetCairn metadata. `npm run check`: 12 files, 191 tests.
- Hosted development site is in live mode (commits `03d215c`, `e32fc8f`).
- Hosted: Cloudflare preview environment set to live mode with public Supabase values; CSP allows the development Supabase origin.
- Owner verified on the hosted site: Resend delivery to Gmail, 6-digit code sign-in, session restore, unmatched state, membership verification, account dialog, TOTP enrollment and challenge at `/admin`. One defect found and fixed (`user_profiles` initialization request not sent). The owner is administrator of the dev `oes2027` conference with a dev registration. Results: COMPLETION_REPORT_PHASE_005.md.

## Phase 004 (2026-12-01)
- 7 migrations applied to `njrhqkhmeipbuqptesyx` only: 22 tables, composite conference FKs, validation/audit/directory triggers, private helpers, explicit grants, 66 RLS policies. Production project untouched.
- Fictional development seed applied (OES 2027 demo conference plus an isolation organization with published, draft and archived conferences).
- pgTAP authorization tests: 6 suites, 154 assertions, all passing on the development project (each run rolled back). They found one real defect (CHECK validators not executable by client roles), fixed by a new migration.
- Security advisor: no warnings (1 intentional INFO). Performance advisor: unused-index INFO only (empty database).
- Generated types in `src/types/database.generated.ts`; Supabase client typed. The frontend still uses the prototype data source.
- Prototype mode is now opt-in for builds; plain builds contain no sample data.
- Docs: DATABASE_SCHEMA.md, SECURITY_MODEL.md, COMPLETION_REPORT_PHASE_004.md.

## Task 003A: hosted development environment (2026-12-01): complete
- Live at https://development.oes-dev.pages.dev behind Cloudflare Access (email one-time PIN, account members). Every push to `development` rebuilds it automatically; `main` and other branches never build; production deployments are off.
- Hosting files: `public/_headers` (security headers, noindex), `public/robots.txt`, `.node-version`. Preview-time control enabled only on `development` builds.
- No Supabase connection; production Supabase untouched. Details: docs/DEPLOYMENT.md.

## Completed (Phases 001 to 003)
- Phase 001 foundation; Task 001A Supabase plugin and rules; Phase 002 design system and shell (baseline commit `299e3e5`).
- Phase 003 (fictional data, local state only):
  - Typed mock data layer and data-source boundary; fictional 3-day sample schedule (30 sessions), 7 tracks, 3 venues/8 rooms, 6 speakers, 4 announcements, 4 resources, 3 placeholder sponsors, 6 information items, 14 attendee profiles (2 not opted in).
  - Home with before/during/after states and a dev-only time simulator.
  - Schedule: day tabs, search, track and type filters, clear filters, concurrent grouping, URL-preserved state.
  - Session details, speakers, venues, announcements, conference information, sponsors, resources, help, functional More menu.
  - Simulated demo account (Sam Carter), guest restrictions, sign-in prompt that completes the pending action.
  - Personal agenda with persistence, day grouping, conflict detection and warnings, ICS export (session and agenda).
  - Attendee directory (verified-attendee gate, opt-in only, search, interest filter, detail views).
  - Editable demo profile, default-off directory consent with immediate withdrawal, separate public email opt-in, preview, reset.
  - Persistent prototype banner; bottom navigation large-text Menu mode.

## Verification (Phase 003, 2026-12-01)
- `npm run check`: typecheck pass, lint pass (0 warnings), 144/144 tests pass, build pass.
- Production build contains the prototype banner but not the time simulator or design preview.
- Chrome (Playwright) at 320, 390, 768, 1024, 1440px, guest and demo states, 17 routes: 85 page checks, no horizontal scrolling, bottom nav never covers content, no console errors, axe-core 0 violations (including contrast).
- 150% and 200% browser text size at 320 and 390px across 13 routes: no horizontal scrolling; bottom nav switches to Menu mode with full labels; axe clean with menu open.
- Keyboard: guest add, sign-in dialog, demo sign-in completes the add and announces it; reduced motion honored.
- No manual screen reader testing yet.

## Known limitations
- Prototype mode is opt-in for builds (dev server and `development` branch only); builds without it contain no sample data.
- localStorage persistence is per browser, unencrypted and resettable; it is not production storage.
- With real time (before Sept 2027) only the two pre-conference announcements are published; use the dev time simulator to preview other states.
- Directory filtering and access are simulated in the client; real enforcement requires Supabase RLS.
- Time simulator affects only the current browser and dev builds.
- At 200% text the prototype banner and header take significant height on phones.
- Calendar exports are static snapshots (stated in the UI).

## Required configuration
None for local use. `VITE_ENABLE_PROTOTYPE=true` to include the prototype in a local build.

## Owner decisions needed (for launch)
- DSE status meanings for the real export (configured per source in the import wizard) and which registration link is final.
- Email capacity: owner plans to upgrade Resend for the event month; Supabase per-IP sign-in limits for shared venue Wi-Fi still need raising for the event (see AUTHENTICATION.md).
- CAPTCHA for production sign-in: owner prefers no additional vendor; Cloudflare Turnstile (existing Cloudflare account) recommended for the production-hardening phase.
- Whether schedule content is public before sign-in (currently yes, also in RLS).
- Official dates, venues, logo, registration URL, contacts, evaluation link.
- Production hosting under app.meetcairn.app and university privacy, accessibility and security review.

## Recommended next task
Phase 012 (conference lifecycle and annual reuse) once the owner provides its specification.
