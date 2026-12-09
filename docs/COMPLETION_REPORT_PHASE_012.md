# Completion Report: Phase 012, Conference Lifecycle, Annual Reuse and Demonstration Readiness

Date: 2026-12-09. Branch `development`. Supabase development project `njrhqkhmeipbuqptesyx` only.

Status: implemented, verified by automated frontend tests, all 14 database suites on the development project (546 assertions), advisors and local real-browser checks, deployed to the protected development site, and **accepted by the owner on 2026-12-09** (all section 14 steps passed, including creating a next conference with owner-granted creation authority).

## 1. Implementation summary
- Explicit, organization-scoped **conference-creation authority** (`conference_creators`), separate from administrator assignments and granted only by trusted operators.
- **Create next conference** wizard (Settings > Next conference) backed by one atomic, idempotent, concurrency-safe database operation (`create_next_conference`). New conferences always start in draft, in the source conference's organization, with days generated from the entered dates, only the selected configuration copied (new ids, remapped rooms), and only the creator assigned.
- **Conference selection** shows every assigned conference with dates, web address and status; switching resets all page state.
- **Lifecycle explanations** before publishing, returning to draft and archiving; archived conferences can be returned to draft.
- **Directory availability** per conference, enforced by RLS, with the required closed message; consent untouched.
- **Revocation resets directory participation**, so reinstatement never republishes a profile.
- **Your conference data** (`/account/data`): owners withdraw consent, clear agendas and delete profiles for any conference, including archived ones.
- Documentation: CONFERENCE_LIFECYCLE.md (rollover, authorization, directory, archival, files, recovery), DEMONSTRATION_GUIDE.md (reviewer access, maintenance, walkthrough), updates to ORGANIZER_GUIDE, ADMINISTRATION, ARCHITECTURE, DATABASE_SCHEMA, SECURITY_MODEL, DECISIONS (102–109), DEVELOPMENT_STATUS.

## 2. Existing functionality reused
Admin gate (`AdminRoot`: session, assignment, aal2), `useAdminLoad`, `api.updateConference` with optimistic concurrency, `ConfirmDialog`, `UnsavedChangesGuard`, error-HINT mapping, conference-scoped routes and `adminPath`, `DirectoryProvider` refresh and clearing logic, `withdraw_directory_consent`, owner delete policies, audit triggers and `write_audit`, the private-schema definer + public invoker wrapper pattern, test fixtures and the SQL bundler.

## 3. Conference creation and rollover
Wizard steps: (1) source conference (only assigned conferences in an organization where the account may create), name, short name, web address with the resulting `/c/<slug>` shown, start and end dates (required, at most 14 days, never inferred), time zone; (2) configuration with record counts; (3) review including the "never copied" list, then create; (4) result counts and **Open the new draft conference** (assignments reload, then navigation). The idempotency key is generated per reviewed set of details and kept across retries; after a network failure the page says retrying is safe.

Database operation `create_next_conference` (definer in `private`, invoker wrapper in `public`, `authenticated` only) in one transaction: authority checks, validation, advisory lock per key and per slug, conference insert (draft, organization from the source, year from the start date, optional brand colors), creator's admin assignment, one draft day per date, selected copies, audit `conference.created_from_source` with counts, request record. Any error rolls everything back.

## 4. Creation authorization
Requires all of: `auth.uid()`, JWT `aal2`, `private.is_conference_admin(source)`, a `conference_creators` row for the source's organization, and an active organization. The client never supplies an organization, status or administrator list. Creation authority cannot be inserted by clients (no grant), each account reads only its own rows, grants and removals are audited. No organization-wide administrator role was added. **No authority has been granted to anyone yet**: the owner decides (SQL in CONFERENCE_LIFECYCLE.md section 7).

## 5. Configuration-copy behavior
| Item | Default | Copy rule |
|---|---|---|
| Brand colors | on | Five color fields; logo not copied |
| Session types, tracks | on | Same names, descriptions, order, colors, publication status; new ids |
| Venues | off | All fields except ids; publication status kept |
| Rooms | off (needs venues) | `venue_id` remapped through a source→new id map |
| General information | off | Copied as drafts |
| Days | always | Generated from the new dates, as drafts |

Never copied: sessions and times, speakers and assignments, sponsors, announcements, resources, registration and evaluation links, registration sources and mappings, registrants, observations, import history, memberships, agendas, attendee profiles, directory records and consent, audit history, other administrators, files. Decision 104 explains why copied configuration keeps its status.

## 6. Conference isolation
Suite 14 verifies: other admins of the source conference cannot see the new draft; visitors cannot read it or its configuration; an existing eligible attendee gets `unavailable` (draft) and `not_matched` (published) for the new conference; the source conference row and all its counts are unchanged; no copied room references the source; copies have new ids; an admin of another conference or a creator of another organization is refused. Composite foreign keys remain the backstop.

## 7. Directory lifecycle
`conferences.directory_open` (default true, so existing directories, including the owner's demonstration directory, stay open). Directory select policy requires `private.is_directory_open`. Closed: listings and direct detail lookups return nothing; the attendee app reads the flag on every directory load and shows "The attendee directory is currently closed for this conference.", clearing listings at the next refresh; agendas, content and resources unaffected; owners can still withdraw and delete. Reopening is an explicit admin action with its own confirmation and only shows attendees still opted in; email sharing is unchanged. Closing and reopening are audited. No automatic schedule; a future optional closing date is documented as a possible enhancement.

## 8. Revocation and consent behavior
Triggers on `conference_registrants` (status to revoked) and `conference_memberships` (status to revoked, or deletion) set `directory_opt_in` and `show_public_email` false for that account in that conference. Profile details are kept. Reinstatement leaves participation off until the attendee opts in again (regression tests in suite 14). Suite 04 was adjusted: it now recreates a stale listing on purpose to keep testing the policy on its own.

## 9. Organizer recovery
CONFERENCE_LIFECYCLE.md section 7: provisioning administrators and creation authority, lost authenticator (identity confirmed out of band, factor removed by trusted support, re-enrollment), lost access, departure and replacement, recommendation of at least two individually assigned administrators. No MFA bypass, shared credentials or self-service recovery. Gen and Calder receive no administrative privileges without explicit owner authorization.

## 10. Demonstration environment readiness
The protected development site remains the demonstration environment. DEMONSTRATION_GUIDE.md covers Cloudflare Access reviewers, test registrations, attendee-only testing, administrator MFA when authorized, no-code maintenance and an 11-step walkthrough. Data review (read-only query on dev): 3 published days (14, 10, 7 published sessions), 7 published speakers, 3 venues, 8 rooms, 2 live announcements, 6 information items, 3 sponsors, 5 resources (1 available), 1 canceled and 1 draft session from acceptance tests; no logo, registration link or organizer contact (correctly "to be announced"). No data was changed. A separate demonstration conference was **not** created (owner decision: keep using `oes2027`).

## 11. Database migrations
`20261209230000_phase012_conference_lifecycle.sql`: tables `conference_creators`, `conference_creation_requests` (RLS on, default grants revoked, indexes on every foreign key), column `conferences.directory_open`, `private.is_directory_open`, replaced directory select policy, updated `private.audit_conference`, `private.reset_directory_participation` and two triggers, `create_next_conference`, `my_conference_data`. Applied on dev by the owner on 2026-12-09 (SQL Editor script `phase-012/APPLY_PHASE_012_MIGRATION.sql`); recorded version `20261209230000` matches the filename. `src/types/database.generated.ts` regenerated from dev afterward (4 lines differed from the hand edit).

## 12. Frontend and database test results
- `npm run check`: 25 test files, 391 tests passed (Phase 010: 370). New: `src/admin/lifecycle.test.ts`, `src/app/liveLifecycle.test.tsx` (selection and switching, archive consequences, directory close/reopen, creation offered only with authority, wizard validation, request arguments without organization id, safe retry with the same key, slug conflict, owner data page with axe), three directory-closure tests in `liveDirectory.test.tsx`.
- Database, local PostgreSQL 16 with all migrations and the seed (stubbed `auth`/`storage`): suites 01–13 unchanged counts (448) plus new suite 14 (98) = **546 assertions, 0 failures**, also through the combined SQL Editor bundle. Concurrency checked with two real sessions: different keys and the same slug create exactly one conference (the other gets `slug_taken`); the same key twice returns `replayed` and creates one.
- Development project (owner ran `ALL_SUITES.sql` in the SQL Editor): suites 02–12 and 14 pass (14: 98/98, 05: 38/38). Suite 01 (4 failed assertions) and 13 (1) used absolute counts that the owner's Phase 010 acceptance edits on dev changed (31 published sessions, 7 speakers, 5 resources, 4 import batches); not product defects. Both now compute expected counts from the data or scope to their own idempotency key; rerun on dev through the Supabase tool: 01 29/29, 13 67/67. Dev total: 546 assertions, 0 failures.
- Advisors after the migration: security, INFO `rls_enabled_no_policy` on `conference_creation_requests` (intended: no client access, written only by the trusted function) and `organizations` (pre-existing, same reason); WARN leaked password protection (not applicable: passwordless email code, no passwords). Performance: INFO unused indexes only (new foreign-key covering indexes, kept deliberately). No new findings to resolve.

## 13. Browser and hosted deployment results
Local live build, real Chromium, intercepted Supabase requests (`scripts/admin-browser-check.mjs`, now also Settings with the new sections, the wizard's three steps and `/account/data`), 375 and 1280 px: no axe violations, no horizontal overflow, no console errors, no touch targets under 44 px. Hosted deployment: `development` at 0b1cca3, Cloudflare Pages check passed. Hosted owner acceptance: completed 2026-12-09; all section 14 steps passed.

## 14. Owner acceptance instructions
Prerequisites: migration applied; owner granted creation authority to their own account (decision); signed in at `/admin` with the authenticator.
1. Open `/admin`, choose Outdoor Economy Summit 2027.
2. Settings > Next conference > Create next conference.
3. Enter fictional future dates (for example 2028-10-03 to 2028-10-05) and a unique test slug (for example `oes-rollover-test`).
4. Keep the defaults and also select venues, rooms and general information; check the counts.
5. Review (route shown, "never copied" list), create.
6. Open the new draft: Schedule is empty; Attendees shows no registrations.
7. Days, types and tracks, Venues and rooms, Conference information (drafts) are present; colors match; logo is empty.
8. Switch back (Account > Switch conference): the 2027 conference is unchanged (sessions, registrations, settings).
9. Switch between the two conferences; each shows only its own data.
10. Draft preview of the new conference works.
11. In a private window (Access sign-in only), `/c/oes-rollover-test` shows the not-available state.
12. Directory closure: on an approved test conference (or on `oes2027` only if you approve a brief closure), close the directory, confirm the attendee message and that listings and detail links are unavailable, then reopen and confirm your listing returns.
13. Owner cleanup: open My Profile > "Your conference data" and confirm your conference data is listed with its actions (do not delete your own test profile unless intended).
14. Archive the disposable test conference (`oes-rollover-test`) and confirm it stays in your conference list as Archived.
15. Confirm the 2027 demonstration still works (home, schedule, agenda, directory).

Result (2026-12-09): the owner granted creation authority to their own account in the dev SQL Editor and performed all steps; everything behaved as intended.

## 15. Remaining limitations
- Creation authority and administrator assignments are granted in the SQL Editor (trusted support); there is no management screen by design.
- Logo and files must be uploaded again for a new conference.
- Conference length for creation is limited to 14 days.
- Directory closure takes effect for already open attendee screens at their next refresh (within 60 seconds, on return to the tab or on reconnect); the database refuses every request immediately.
- Carried forward (unchanged): independent server-side file-content validation; malware scanning; signed URL expiry and revocation limits; simultaneous registration-import commit testing; simultaneous membership-claim testing; manual screen-reader testing; remaining performance optimization (large admin chunk warning); production authentication capacity; CAPTCHA; production privacy and retention approvals; official OES artwork; confirmed DSE status mappings; outstanding two-account directory privacy acceptance tests.

## 16. Recommendations for Phase 013
PWA and offline work only for public content; never cache directory data or `/account/data`; keep the directory closed message and owner data page reachable online. Consider an admin screen listing creation grants (read-only) if owners request it.

## 17. Production infrastructure
Untouched: no connection to `azmszfrkufuforbgnpjn`, no production deployment, `main` not pushed, Cloudflare Access unchanged, no new services or purchases, no real participant data imported.
