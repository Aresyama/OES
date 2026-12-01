# Completion Report: Phase 004, Database Architecture and Security Foundation

Date: 2026-12-01. Implemented by Claude Code for review by ChatGPT and the project owner.

## 1. Implementation summary
The ConferenceApp database now exists in the Supabase **development** project `njrhqkhmeipbuqptesyx`. Seven version-controlled migrations create 22 tables covering organizations, conferences, conference content, registrants, memberships, administrators, user and attendee profiles, a consent-based directory projection, personal agendas and an audit log. Composite foreign keys keep every relationship inside one conference, and triggers validate dates, times (in each conference's time zone) and publication dependencies. Default-deny authorization combines explicit grants with RLS (66 policies) and narrowly scoped helpers in a private schema. Administrator access requires MFA (aal2).

A fictional development seed, generated from the prototype content, is loaded. Six pgTAP suites (154 assertions) ran under real `anon` and `authenticated` identities and all pass. They found one real defect, which a new migration fixed. TypeScript types are generated and the Supabase client is typed. Prototype mode is now opt-in for builds. The attendee app is unchanged and still runs on fictional data without Supabase.

## 2. Tables created
`organizations`, `conferences`, `conference_days`, `session_types`, `tracks`, `venues`, `rooms`, `speakers`, `sessions`, `session_speakers`, `announcements`, `resources`, `sponsors`, `information_items`, `user_profiles`, `conference_registrants`, `conference_memberships`, `conference_admins`, `attendee_profiles`, `attendee_directory`, `agenda_entries`, `audit_log`. Fields, constraints and purposes: docs/DATABASE_SCHEMA.md.

## 3. Migration files
Applied to the development project in this order. Each local filename equals the version Supabase recorded, and file contents match the applied statements.

| Version | Name |
|---|---|
| 20261201232132 | core_organizations_conferences |
| 20261201232208 | conference_content |
| 20261201232235 | users_registration_membership |
| 20261201232236 | attendee_profiles_agendas |
| 20261201232406 | authorization_rls |
| 20261201232453 | integrity_triggers_indexes |
| 20261201233448 | grant_validation_helpers (fix found by the tests) |

The migration history was empty before this phase. No remote reset was performed.

## 4. Database relationships
Organization 1─* conference. Each conference owns its days, types, tracks, venues (with rooms), speakers, sessions, announcements, resources, sponsors, information, registrants, memberships, admins, attendee profiles, directory rows, agenda entries and audit entries. References between conference-owned rows use composite keys `(conference_id, id)`, so for example a session cannot reference a room, track, day or speaker of another conference, and an agenda entry cannot reference another conference's session. `conference_id` is immutable after insert. Track and room deletions set the session reference to null; day and type deletions are restricted while sessions use them; content cascades when a conference is deleted. Entity diagram: docs/DATABASE_SCHEMA.md.

## 5. RLS policy summary
RLS is enabled on all 22 tables; 66 policies. Supabase default grants are revoked and privileges granted per table and column.
- Anonymous: published rows of published conferences only, with relationship checks (sessions require visible day/type/track/room, rooms a visible venue, speaker links both ends) and time-gated announcements. No access to registrants, memberships, admins, profiles, directory, agendas, audit log or organizations (privilege denied, not just filtered).
- Signed-in, not eligible: public content, own user profile, own memberships and admin assignments (read only).
- Eligible attendee: own attendee profile (create/update while eligible; read/delete always), own agenda (add published sessions of the same conference; read/delete), directory of the same conference.
- Conference admin (assigned + aal2): all content of that conference including drafts, conference presentation fields and status, registrants, memberships (read), audit log (read). No access to attendee profiles, directory or agendas.
- Trusted provisioning only: organizations, conference creation, admin assignments, memberships, audit entries.
Full matrix: docs/SECURITY_MODEL.md.

## 6. Authorization helpers
In schema `private` (not exposed). Security definer functions use `search_path = ''` and schema-qualified references, and execution is revoked from `public`.
- `has_mfa()`: JWT `aal = aal2` (invoker).
- `is_conference_published(conference)`: publication status only.
- `is_conference_admin(conference)`: caller's own assignment AND MFA.
- `is_eligible_attendee(conference)`: caller's active, verified membership + eligible registrant + published conference.
- `is_listed_attendee_eligible(user, conference)`: answers only for callers eligible in that conference (directory policy).
- Immutable validators `is_email`, `is_http_url`, `is_hex_color`, `is_slug` (used by CHECK constraints).
- Trigger functions (validation, directory sync, consent timestamp, audit, `updated_at`, conference-change guard) are not executable by any client role.

No helper reads `user_metadata` or other user-editable data.

## 7. Attendee directory privacy implementation
`attendee_directory` is a projection table written only by a trigger on `attendee_profiles`, in the same transaction. A row exists only while `directory_opt_in` is true. `public_email` is copied only while `show_public_email` is true and is never filled from the sign-in email. Turning off either consent, or deleting the profile, removes the row or the email immediately. Both default to false, and `directory_consent_at` is set by a trigger. Clients have select-only access, without the `user_id` column. The policy requires the viewer to be eligible in the same conference **and** the listed attendee to still be eligible, so stale rows of revoked attendees are hidden. Direct id lookups go through the same policy, and full profiles remain owner-only.

## 8. Seed data summary
`supabase/seeds/development.sql`, generated by `src/prototype/devSeed.ts` from the prototype sample content. A test fails if the file is stale. Applied manually to the development project, it returned 33 sessions and 4 conferences.
- Organization "ConferenceApp Development (fictional)" with the published demonstration conference `oes2027` (illustrative dates Oct 5 to 7, 2027; no official logo, registration URL or contacts). It has 3 days, 10 session types, 7 tracks, 3 venues, 8 rooms, 6 speakers, 30 sessions with speaker links, 4 announcements, 4 coming-soon resources, 3 placeholder sponsors and 6 information items. Fixtures: a draft speaker, a draft session, a draft announcement and an expired announcement.
- Organization "Isolation Test Organization (fictional)" with a published isolation conference (America/New_York), a draft conference (Europe/London) and an archived conference (America/Chicago).
- No people, accounts, registrants or email addresses. The seed is idempotent (deterministic UUID v5 ids computed in SQL, upserts) and never runs automatically (seeding is disabled in `supabase/config.jsonc`).

Note: the seed's conference, session and announcement inserts created 43 audit entries with no actor. They are the expected result of the audit triggers.

## 9. Executed database tests and results
pgTAP files in `supabase/tests/`, executed on the development project through Supabase MCP `execute_sql`, using the bundles produced by `scripts/bundle-db-tests.mjs`. Each run is a single transaction that ends in `ROLLBACK`. Identities are switched with `set role anon|authenticated` plus `request.jwt.claims` (sub and aal) for synthetic `auth.users` rows (`@example.test`). Only suite 06 runs as the table owner, on purpose, to test constraints themselves. A query after the runs confirmed no test users, registrants, memberships or profiles remained and pgTAP was not left installed.

| Suite | Covers | Result |
|---|---|---|
| 01_public_content | published vs draft/archived conferences and content, future/expired/draft announcements, relationship leakage (unpublished track, unpublished venue, unpublished conference), `storage_path`, anon denial on 9 private tables, anon writes | 29/29 pass |
| 02_eligibility | non-eligible user, registrant enumeration, self-membership and self-registration, eligibility per conference, registrant revocation, membership revocation, immediate revocation, archived conference, `user_metadata` claims ignored | 20/20 pass |
| 03_agendas | owner add/read, duplicates, overlaps allowed, unpublished session, cross-conference session, ineligible conference, other user's agenda (write, read, delete), no updates, admin denied, post-revocation add denied but delete allowed | 16/16 pass |
| 04_privacy | defaults off, profile for another user, consent timestamp and ownership not client-writable, no projection without opt-in, projection contents, email consent and withdrawal, directory withdrawal, cross-conference, `user_id` hidden, other profiles and direct-id lookups, non-eligible/revoked/admin viewers, revoked listed attendees hidden, revoked owner can read and delete but not edit | 28/28 pass |
| 05_admin | aal1 admin denied (writes, drafts, registrants, audit), aal2 admin within own conference only, cross-conference insert/update, moving content between conferences, organization/slug changes, registrant management, self-assignment and admin grants, audit read scope, audit insert/update/delete denied, actor recorded, no emails in audit metadata, assignment removal | 35/35 pass |
| 06_integrity | cross-conference FKs (room, session day/track, speaker link, agenda, membership), time order, day agreement in the conference time zone (both directions), day outside dates, duplicate dates, conference date and time-zone changes, invalid time zone, track name normalization, registrant email normalization and format, single claim per registrant, active membership rules, one profile per conference, publishing with unpublished references, announcement publication time | 26/26 pass |

**Total: 154 of 154 assertions pass.** No required test category could not be executed.

Test failures found during the work:
- **Real defect (fixed):** the CHECK constraints call `private.is_email` / `is_http_url`, which client roles could not execute. Every attendee-profile write and every admin registrant insert failed with "permission denied for function". Migration `20261201233448_grant_validation_helpers` grants execute on the four pure validators to `authenticated` and `service_role`. Suites 04 and 05 were rerun and pass.
- **Test-authoring errors (fixed in the tests):** an FK test hit the membership trigger first; a time-zone test asserted the wrong direction (now a pair of accept/reject cases); a publishing test used a session whose optional references were null; a test used an already-claimed registrant.

## 10. Security advisor results
One INFO finding: `rls_enabled_no_policy` on `public.organizations`. This is intentional: clients have no privileges on organizations, and organization management is a trusted provisioning operation per the spec. No warnings or errors.

Manual review (spec 32):
- RLS enabled on all 22 public tables.
- `public` contains no functions.
- Anon has select only on the 12 public content tables (`resources` column-limited) and no write privileges.
- Every security definer function sets `search_path`.
- The `private` schema is usable by API roles only through the granted helper functions.
- Data API exposed schemas cannot be read from SQL. The project default exposes `public` and `graphql_public`, not `private`; the owner can confirm under Project Settings > Data API.

Passing advisors does not establish that the application is secure.

## 11. Performance advisor results
Fourteen INFO `unused_index` findings, expected on an almost empty database with no application traffic:
- `rooms_venue_idx`
- `sessions_schedule_idx`, `sessions_type_idx`, `sessions_track_idx`, `sessions_room_idx`
- `session_speakers_session_idx`
- `announcements_visibility_idx`
- `sponsors_conference_idx`
- `conference_memberships_registrant_idx`
- `conference_admins_created_by_idx`
- `attendee_directory_user_idx`
- `agenda_entries_session_idx`
- `audit_log_conference_idx`
- `conferences_organization_id_idx`

They support foreign keys, schedule retrieval and authorization checks listed in spec 29 and are kept. Re-evaluate after real usage. There were no unindexed-foreign-key or RLS init-plan warnings: policies wrap `auth.uid()` in `select`.

## 12. Generated TypeScript types
`src/types/database.generated.ts`, generated from the development database (public schema, 22 tables). It is separate from the domain models in `src/data/types.ts`. `src/lib/supabase.ts` now returns `SupabaseClient<Database>`. No live queries were added. A drift test checks that the generated tables match the tables created by migrations and that the file never references the production project. Mapping plan: docs/ARCHITECTURE.md ("Supabase integration boundary").

## 13. Frontend verification results
- `npm run check`: typecheck pass, lint pass, 8 test files / 149 tests pass (including the new seed and type drift tests), build pass.
- Prototype safety (spec 34): prototype mode is now opt-in. It is on for the dev server, tests and Cloudflare `development` builds, and off for every other build. Flag defaults are build-time constants, and `package.json` `sideEffects` lets the bundler drop unused modules.
- A plain build contains no sample data, no banner and no time control.
- A `CF_PAGES_BRANCH=development` build contains the prototype, the banner and "Preview time".
- Headless Chrome check of both builds on Home, Schedule, Speakers and Info: both render with no console errors. The prototype build shows sample content; the plain build shows empty states and no demo sign-in.
- Demo sign-in is client-only and carries no JWT, so it cannot grant database authorization.

## 14. Development deployment status
- Committed locally to `development` with the message "Implement Supabase database architecture and authorization foundation".
- **Not yet pushed.** Pushing must wait for one owner check (see section 17); everything else checked clean:
  - Cloudflare Pages `oes-dev` (via API): production deployments disabled, previews only for `development`, no environment variables.
  - Repository: no GitHub Actions workflows, no secrets, no real attendee data, no email addresses in the seed.
  - Supabase "Deploy to production" is OFF, per the owner. It only affects the production branch (`main`), which is never pushed.
- Once pushed, Cloudflare rebuilds the development site with prototype mode on, so its behavior stays the same.
- `main` was not pushed or merged.

## 15. Deviations from this specification
- Tests ran on the remote development project inside rolled-back transactions rather than a local stack (spec 4 and 31 allow this; no Docker on the owner's PC). The same files run unchanged with `supabase test db`.
- The validator-grant fix was added as a seventh migration rather than editing an applied one.
- Migration files 2 to 6 were named manually by the CLI convention because `supabase migration new` hung in this environment. They were then renamed to the exact versions Supabase recorded.
- Prototype isolation required small build-level changes: `vite.config.ts` flag defaults and `package.json` `sideEffects`.
- Admin read access to conference content includes archived conferences of their own (spec 7 permits this).

## 16. Unresolved security or technical issues
- Membership creation, admin provisioning and MFA enrollment have no application workflow yet (Phase 005+). Until then they are manual trusted operations.
- Directory rows of revoked attendees persist (hidden by policy) until the profile changes or is deleted. A future clean-up job could remove them.
- Archived conferences hide their sessions from attendees, so an attendee's saved agenda entries become unreadable as sessions after archiving.
- Content policies call security definer helpers per row. This is fine at the expected scale (about 250 attendees, about 30 sessions) and should be re-measured with real data.
- Auth configuration (OTP lifetime, rate limits, redirect URLs), Storage policies and session/MFA step-up policies are not configured yet.
- Institutional privacy, accessibility and security review is still required.

## 17. Required owner actions
1. **Before the push:** in the **production** project `azmszfrkufuforbgnpjn`, open Project Settings > Integrations > GitHub and confirm:
   - **Automatic branching** is OFF. If it is on, every pushed branch runs the migrations on a Supabase preview branch, a separate and possibly billed database.
   - **Deploy to production** is still OFF.
   - The production branch is `main`, not `development`.

   Claude has no access to that project by design.
2. Optional: in the development project, confirm Project Settings > Data API exposed schemas do not include `private`.
3. Decide how the first conference administrators are provisioned and how they enroll in MFA (needed for Phase 005).
4. Confirm the attendee eligibility source (registration export format) for Phase 005.

## 18. Recommended integration considerations for Phase 005
- Add `supabaseDataSource` implementing `ConferenceDataSource`, with explicit, unit-tested mapping from generated row types to `src/data/types.ts`. Resolve conferences by slug. Load published content in one round trip per table, or with embedded selects.
- Select the data source at startup. Prototype mode uses the prototype source. Otherwise use Supabase, and show a clear error when its public configuration is missing (never fall back to sample data).
- Supabase Auth with email code. Membership verification as trusted server-side code (an Edge Function or a narrowly scoped security definer RPC) that matches the verified sign-in email to `conference_registrants.normalized_email` and creates the membership. Never accept a client-supplied registrant id or email.
- Admin sign-in with MFA enrollment and an aal2 step-up before admin screens.
- Replace localStorage agenda and profile with `agenda_entries` and `attendee_profiles`. The directory reads `attendee_directory`. Handle RLS denials (42501) as "not eligible" states, not errors.
- Regenerate types and rerun `supabase/tests/` and the advisors after every migration.

## 19. Development project reference used
All database operations in this phase (migrations, seed, tests, advisors, type generation) targeted **`njrhqkhmeipbuqptesyx`**. The project URL was verified as `https://njrhqkhmeipbuqptesyx.supabase.co` before the first migration. The MCP connection is scoped to this project only.

## 20. Production Supabase project
The production Supabase project **`azmszfrkufuforbgnpjn` was not connected to, inspected, modified, seeded, reset or deployed to** in this phase. No credentials for it were requested or used, and no files reference it except documentation and a test asserting that generated types do not.
