# Completion Report: Phase 009, Announcements, Resources and Attendee Experience Consolidation

Date: 2026-12-05. Branch `development`. Supabase development project `njrhqkhmeipbuqptesyx` only.

## 1. Implementation summary
- **Directory refresh privacy:** a failed directory or attendee-detail refresh now hides previously loaded listings immediately and shows "We couldn't refresh the attendee directory" / "Please check your connection and try again." with **Retry**. Listings return only after a successful, eligibility-confirmed load. The 5-minute stale window from Phase 008 is removed. Clearing on eligibility denial, uncertain eligibility, sign-out, account switch and conference switch is unchanged (immediate). 60 s refresh while open; no Realtime, no persistence.
- **Contact-email consent:** changing or clearing an already shared contact email turns email sharing off in the database; the new address becomes visible only after a separate, explicit **Share my contact email** action. The form warns before saving ("Changing or removing your contact email turns off email sharing…") and confirms afterwards.
- **Withdrawal with unsaved edits:** withdrawing directory participation or email sharing is never blocked by unrelated unsaved edits, and the draft is kept (now covered by tests). Publishing still waits for a save, as before.
- **Unsaved-changes guard:** in-app navigation away from a dirty My Profile form opens an accessible dialog "You have unsaved changes." with **Continue editing** and **Discard changes**. Browser unload protection kept. Sign-out passes a bypass flag and account switches remount the editor, so the guard never holds up security or account transitions. Nothing is written to browser storage.
- **Profile photographs:** disabled at the database level (migration below).
- **Announcements:** Home shows the two newest active urgent notices in full plus "View all N urgent announcements", with the note that the app is not an emergency alert service. Announcement details show the expiry time and a refresh control; multi-line bodies keep their line breaks.
- **Resources:** all four database kinds are supported and labelled (Document, Link, Conference evaluation, Resource) with Available, Coming soon or Not available online yet. Only available resources with a valid http(s) URL are links (`ExternalLink`, `noopener noreferrer`). The conference's `evaluation_url`, when configured, appears as a Conference evaluation card. Refresh control added.
- **Help:** rewritten for the implemented features: sign-in with the registration email, six-digit codes, registration matching, saving and removing sessions, overlaps, calendar exports (explicitly: downloaded events do not update automatically), optional profiles, directory and contact-email consent, refreshing. Organizer contact details appear only when the conference has them configured.
- **Live-mode wording:** removed "prototype" wording from screens reachable in live mode (sample date badge, sample speakers and announcement notes, calendar export note); fictional-content labelling on the development site is kept.

## 2. Existing functionality reused
`DirectoryProvider`, `useDirectory`, `useOwnProfile`/`LiveProfileProvider`, `DirectorySettings`, `ProfileForm`, `changedDetails`, `Dialog` (native `<dialog>`), `ErrorState`, `ExternalLink`/`safeHttpUrl`, `RefreshControl` and the public-content refresh, `publishedAnnouncements`/`activeUrgentAnnouncements`, `AnnouncementCard`, `ResourceCard`, `toConferenceConfig`, the fake Supabase client and the database test bundler. No new dependencies.

## 3. Outstanding Phase 008 issues resolved
| Phase 008 item | Resolution |
|---|---|
| Suite 05 exact counts | Remaining absolute counts replaced (own admin assignment checked with `results_eq`, draft access by fixture id). Still 37 assertions, none weakened. Owner run: 37/37 (section 7). |
| `photo_url` client-writable | Revoked (section 5). |
| Stale directory results up to 5 minutes | Replaced by immediate concealment (section 1). |
| No in-app unsaved-changes guard | Implemented. |
| Onboarding "Not now" not remembered | Deferred as allowed: no straightforward implementation without a schema change. |

## 4. Announcement and resource verification
- **Announcements (live):** requested with `status = published`, `published_at <= now` and not expired, newest first; the client re-applies the window on every render, so future and expired items stay hidden and an announcement disappears at expiry even without a refresh. Drafts never reach the attendee interface, including for administrators (query filter). Detail routes use the same filter (future, expired and draft ids show "Announcement not found"). Priority badges are text (Information, Update, Urgent) with color as a secondary cue. Timestamps use the conference time zone. Manual refresh on the list and detail; automatic public refresh unchanged.
- **Resources (live):** published only, `storage_path` never selected or rendered. Verified kinds and states, invalid (`javascript:`) and missing URLs render no link, drafts hidden, evaluation URL shown only when configured.

## 5. Database migrations and authorization changes
**Review:** `authenticated` held INSERT and UPDATE on `attendee_profiles.photo_url` and SELECT on `attendee_directory.photo_url`; `anon` had none. The development database had 0 profiles and 0 directory rows (nothing to preserve or delete).

**Migration `20261205212238_disable_profile_photos_renew_email_consent.sql`** (applied to the development project only; local filename equals the recorded version):
- `revoke insert (photo_url), update (photo_url) on attendee_profiles from authenticated`; `revoke select (photo_url) on attendee_directory from authenticated`. Columns, check constraints and any existing values are kept; owners still read their own row.
- `private.maintain_directory_consent()` (same trigger) additionally sets `show_public_email = false` on any update where `public_email` changes (including clearing). Unchanged email or unrelated edits keep sharing.
- Generated types unchanged (column grants and a function body do not affect `database.generated.ts`).
- **Advisors after the migration:** security: existing INFO (`organizations` RLS without policies, intentional) and the leaked-password WARN (passwordless sign-in, not applicable); performance: unused-index INFO only. No new findings.

## 6. Frontend and database test results
**`npm run check`:** typecheck pass, lint 0 warnings, **21 files, 319 tests pass** (Phase 008: 20 files, 304), build pass (existing chunk-size warning).

| Test file | New or changed |
|---|---|
| `src/app/liveContent.test.tsx` (new, 9) | Announcement ordering, labels, time zone, future/expired/draft hidden in list and by route, published-only query; multiple urgent notices on Home (2 shown + View all, note); single urgent; resource kinds, availability, safe links, invalid and missing URLs, no `storage_path`; evaluation URL; Help content and organizer contact only when configured, no prototype wording; every More entry opens a working page; axe on Home, announcements, resources, help |
| `src/app/liveDirectory.test.tsx` (+6) | Failed refresh hides listings, failed retry keeps them hidden, successful retry restores; failed refresh hides an open attendee detail; changed and cleared contact email end sharing and need renewed consent; withdrawal of email sharing and directory participation with unsaved edits (draft kept); unsaved-changes dialog (Continue editing, Discard changes); no prompt when clean; sign-out not blocked and draft cleared |
| `src/directory/DirectoryProvider.test.tsx` | Stale-window test replaced by immediate concealment and recovery |
| `src/data/liveData.test.ts`, `src/app/routes.test.tsx` | Resource kind and wording updates |

**Database (development project, each run one rolled-back transaction, via the Supabase tool after the migration):**

| Suite | Result |
|---|---|
| 01 public content | 29/29 |
| 02 eligibility | 20/20 |
| 03 agendas | 16/16 |
| 04 privacy | 28/28 |
| 05 admin | **37/37** (run by the owner in the SQL editor, 2026-12-05) |
| 06 integrity | 26/26 |
| 07 membership | 45/45 |
| 08 agenda status | 9/9 |
| 09 directory and profiles | 38/38 (one setup write split in two so "rejoining does not restore sharing" still starts from sharing on; one assertion added) |
| **10 photos and email consent (new)** | 27/27 |

Afterwards: no `@example.test` users, no profiles and no pgTAP extension remained in the development database.

## 7. Revised suite 05 results
**Result: 37/37 passed** (owner, development SQL editor, 2026-12-05, `ok 1` to `ok 37`, `1..37`). All eleven suites now pass on the development project.

Not executed by Claude: its rolled-back top-level `delete` needs a tool confirmation that does not reach the owner, and the spec forbids bypassing that safeguard. Owner procedure (transactional, changes nothing):
1. Open the **development** project `njrhqkhmeipbuqptesyx` in the Supabase dashboard, SQL Editor, new query.
2. Paste the whole bundle `/mnt/project-files/phase-009/db-tests/05.sql` (generated with `node scripts/bundle-db-tests.mjs supabase/tests/05_admin.sql`). It starts with `begin;` and ends with `rollback;`; it only creates synthetic `@example.test` accounts inside that transaction and never touches existing accounts or registrations.
3. Run; when asked about RLS for the temporary results table, choose **Run without RLS**.
4. Expected output: 38 rows, `ok 1` to `ok 37` and `1..37`. Report any `not ok` line.

## 8. Browser and hosted verification results
- **Local browser (Playwright, Chromium):** live-mode build with Supabase requests intercepted (synthetic fixture rows including three urgent notices, every resource kind and an organizer contact) for Home, Announcements, announcement detail, Resources, Help and More; prototype build for My Profile, Attendees, Resources and Help. Mobile 390×844 and desktop 1280×900: axe-core (WCAG 2.0/2.1/2.2 A and AA, including contrast) 0 violations, no horizontal scrolling, no console errors. Unsaved-changes dialog shown on in-app navigation at 390 px with 0 axe violations. The real development Supabase project could not be reached from the build environment (egress blocked), so live data on the hosted site was not checked by Claude.
- **Hosted:** commit 77594ff pushed to `development`; the Cloudflare Pages check succeeded (deployed to https://development.oes-dev.pages.dev, behind Cloudflare Access). Claude cannot pass Access, so hosted behavior is in the owner checks below.

## 9. Pending owner tests
1. ~~Suite 05 in the SQL editor~~: done, 37/37.
2. On https://development.oes-dev.pages.dev: Home, Announcements, Resources and Help load with development data; Help shows no contact block unless one is configured.
3. Signed in and eligible: My Profile, edit a field, tap Schedule: the dialog appears; Continue editing keeps the text; Discard changes leaves. With unsaved edits, Sign out completes without a prompt.
4. With a contact email shared: change it and save; sharing turns off; share again to publish the new address.
5. Directory open, then go offline (airplane mode) and tap Refresh: listings disappear with Retry; back online, Retry restores them.

**Owner results (hosted site, 2026-12-09):** checks 2 to 4 passed. Check 5 passed on desktop Chrome (DevTools Network set to Offline): after Refresh the listing was replaced by "We couldn't refresh the attendee directory" with Retry. An earlier phone attempt likely still had Wi-Fi on, so no refresh failed. Phase 008 two-account tests (item 6) remain open.
6. Phase 008 two-account tests remain pending (they need a second eligible development account; adding one requires the owner's go-ahead).

## 10. Recommendations and implementation considerations for Phase 010
- **Tables ready for content management:** `conferences` (presentation fields and `status`, `registration_url`, `contact_name/email`, `evaluation_url` are admin-updatable; slug and organization are not), `conference_days`, `session_types`, `tracks`, `venues`, `rooms`, `speakers`, `sessions`, `session_speakers`, `announcements` (title, message, priority, status, `published_at`, `expires_at`), `resources`, `sponsors`, `information_items`, `conference_registrants`.
- **Administrator permissions:** `private.is_conference_admin` requires an assignment in `conference_admins` plus MFA (`aal2`); RLS grants insert/update/delete on all conference content and registrants for the assigned conference only. Assignments are not client-writable (needs a trusted path). Admin rights do not grant attendee eligibility, directory or agenda access (suites 04, 05, 08, 09).
- **Publication dependencies:** sessions cannot be published while they reference unpublished days, types, tracks, rooms or speakers; rooms are public only within published venues; published announcements need `published_at`; available resources need `url` or `storage_path`; the conference itself must be published for any public content. The editor must surface these database errors (`23514`) clearly and order publish actions accordingly.
- **Trusted operations needed:** assigning and removing administrators; DSE registrant import (bulk, with validation and audit); resource document upload and signed URLs (Storage); possibly revocation workflows that also withdraw directory consent.
- **Audit coverage:** triggers audit conferences, sessions, announcements, registrants, memberships and admin assignments (no emails or profile contents). Not audited: days, types, tracks, venues, rooms, speakers, session-speaker links, resources, sponsors, information items.
- **Schema gaps to decide:** no field marks a resource as post-conference or sets when it becomes available (only `availability_status` and display order); no announcement author/updated-by display; no `phone` or website for organizer contact (`OrganizerContact` has them, the table does not); onboarding-dismissal preference has no column; photo storage design before re-enabling `photo_url`; resource documents need a private bucket, policies and signed-URL delivery so `storage_path` stays hidden.
- **Admin UI:** the `/admin` page is a placeholder behind sign-in and TOTP MFA, separate from attendee navigation, and must not be presented as secure beyond what RLS enforces.

## 11. Remaining issues
- Hosted two-account tests (Phase 008 and the new consent and refresh behavior) pending.
- The Home Announcements section still repeats the urgent notices shown above it (existing layout, unchanged to avoid a redesign).
- "Post-conference" resources are distinguishable only by their own title and description until a schema field exists.
- Existing: bundle-size warning; no manual screen-reader testing.

## 12. Confirmation that production infrastructure remains untouched
- **Production Supabase** (`azmszfrkufuforbgnpjn`): not accessed or modified.
- **Development Supabase:** one migration (column privileges and a function replacement); all test runs rolled back; no real participants imported; no persistent accounts, registrations or memberships changed.
- **Git:** `main` not pushed or merged. **Cloudflare:** production deployments stay disabled; Access unchanged. No new services or costs. No secrets in code or docs (the publishable key was not committed).
