# Security Model

How ConferenceApp authorizes access to its database. Structure is in [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md). Automated checks do not by themselves establish that the application is secure; institutional review is still required before launch.

## Principles
- Authorization lives in Postgres (grants + Row Level Security), never only in the UI.
- Default deny: RLS is enabled on all 29 `public` tables, and table and column privileges are granted explicitly (Supabase's default grants on new tables are revoked in each migration).
- Identity comes only from the verified JWT: `auth.uid()` and the `aal` claim. `user_metadata` and other user-editable claims are never used.
- Prototype mode (fictional data, simulated sign-in) never reaches the database: the demo user is a client-side placeholder with no JWT and grants nothing.

## Roles
| Role | How it is determined | Can |
|---|---|---|
| Public visitor | `anon` | Read published content of published conferences |
| Signed-in user | `authenticated`, no active membership | Public content; own `user_profiles` row; own memberships and admin assignments (read only) |
| Eligible attendee | Active, verified membership linked to an eligible registrant of a published conference, AND a confirmed Auth identity whose current email matches the registration (Phase 005) | Own attendee profile and agenda; directory of the same conference |
| Conference admin | Row in `conference_admins` **and** JWT `aal = aal2` | Read and write all content of that conference (including drafts), manage its files and registrants through trusted functions, read its memberships, import history and audit log |
| Conference creator (Phase 012) | Conference admin (aal2) of the source conference **and** a `conference_creators` row for its organization | Create a new draft conference in that organization through `create_next_conference` only |
| Trusted operator | `service_role` / SQL editor (server-side only) | Provisioning: organizations, admin assignments, creation authority, memberships |

Being an admin does not make someone an attendee, and grants no access to attendee profiles, the directory or personal agendas. Admin rights never extend to other conferences of the same organization.

## Administrative MFA
`private.has_mfa()` requires `aal2` **and** (since Phase 014) an authenticator verification in the JWT `amr` claim (TOTP, phone or WebAuthn) less than `private.admin_mfa_max_age()` (8 hours) old; a missing or malformed claim is refused. `private.is_conference_admin()` requires it, so an assigned admin at aal1, or whose verification is older than 8 hours, is treated as an ordinary user. The interface also locks administration after 30 minutes without activity (interface-only control; AUTHENTICATION_CAPACITY.md).

## Registration verification assumptions
- Registrants are loaded by organizers or a trusted import; registration and payment stay external.
- A verified Supabase account is **not** an attendee. Eligibility requires a membership, created only by `public.verify_conference_membership(conference_id)` (Phase 005; details in [AUTHENTICATION.md](AUTHENTICATION.md)). It matches the caller's confirmed `auth.users` email to an eligible registrant of that conference, never reassigns or reactivates, and returns only `verified`, `not_matched`, `unverified_email` or `unavailable`. Clients have no insert or update privilege on memberships, registrants (except admins) or admin assignments.
- Emails are normalized only by trimming and lower-casing; distinct addresses are never merged.
- Revoking a registrant or membership, unpublishing the conference, unconfirming or banning the Auth user, or changing the Auth email removes eligibility on the next query, even for an existing session and even if the JWT still carries the old email. A pending (unconfirmed) email change has no effect.

## RLS behavior (summary)
- **Content tables** (days, types, tracks, venues, rooms, speakers, sessions, session speakers, announcements, resources, sponsors, information): select when the row is published, the conference is published, and related rows are visible to the caller (sessions check day, type, track, room; rooms check venue; speaker links check both ends; announcements are time-gated). Admins of the conference (aal2) can select, insert, update and delete everything in it.
- **Attendee interface (Phase 006):** the live data source requests published rows only and restricts relationships to published records, so administrators see the same public content as visitors in the attendee interface (defense in depth on top of RLS, not a replacement). Resource `storage_path` is never requested.
- **Conferences:** published conferences are public; admins see and edit their own, but only presentation fields and status (column grants exclude `organization_id`, `slug`, `published_at`). Creation is a trusted operation.
- **Organizations:** no client privileges at all (the advisor's "RLS enabled, no policy" note is intentional).
- **Registrants:** admins of the conference only. Attendees cannot read or enumerate them.
- **Memberships:** read own, or as conference admin; no client writes.
- **Admin assignments:** read own; no client writes.
- **User profiles:** owner only; only names are updatable.
- **Attendee profiles:** owner reads and deletes always (cleanup after revocation); create and update require current eligibility; ownership and consent columns are not client-writable. Revoked owners can still turn off directory listing and email sharing through `public.withdraw_directory_consent(conference_id)`.
- **Directory:** select only, for eligible viewers in the same conference, and only rows whose listed attendee is still eligible. `user_id` is not a readable column.
- **Agendas:** owner reads and deletes (also after revocation, for cleanup); insert requires current eligibility and a published, non-canceled session of the same conference (Phase 007 migration `20261205183304`); no updates; admins have no access, and an admin assignment or MFA never grants attendee eligibility.
- **Audit log:** conference admins (aal2) read their conference's entries; no client writes.
- `resources.storage_path` is excluded from client column grants.
- **Registrants (Phase 010):** direct client inserts and updates are revoked; administrators change registrations only through `SECURITY DEFINER` functions that re-check `is_conference_admin` and apply the import rules (no automatic revocation, unknown statuses never grant, revocations and reinstatements only when approved, emails never merged or rewritten).
- **Registration sources, batches, observations (Phase 010):** admins (aal2) of the conference read them; sources are insertable and updatable by admins (name, status meanings, notes only); batches and observations are written only by the commit function.
- **Files (Phase 010):** `conference_assets` is admin-read-only; rows are written by functions. Storage bucket `conference-assets` is private. Storage policies: insert only to the exact path of a pending asset of a conference the caller administers (no overwrite); select (needed to sign URLs) for that conference's admins, and for anyone else only while the file is ready and referenced by published content of a published conference; delete only by admins and only when unused. No listing for the public and no arbitrary-path signing endpoint.

## Lifecycle (Phase 012)
- Conference creation never trusts the client for the organization, administrators or status: the organization comes from the source conference, the only assignment created is the caller's, and the status is always draft. Creation authority is separate from admin assignments, cannot be written by clients and is audited (`creator.granted`, `creator.removed`, no conference). No organization-wide admin role was introduced.
- `conference_creation_requests` has no client privileges; idempotency keys are bound to the account that used them.
- Directory availability is enforced in the directory select policy (`private.is_directory_open`, definer, reveals only the flag, which is already readable on published conferences). Closing does not change consent; reopening cannot list anyone who has not opted in.
- Revocation resets directory participation (trigger), so reinstatement never republishes a profile without a new choice.
- Owner rights after access ends: profile select/delete, agenda select/delete and `withdraw_directory_consent` require only ownership, never eligibility or conference status. `my_conference_data()` (definer behind an invoker wrapper) returns only the caller's rows and conference names.
- Audited events added: `conference.created_from_source`, `conference.directory_closed`, `conference.directory_opened`.

## Attendee directory projection
`attendee_directory` is a table maintained only by the `private.sync_attendee_directory` trigger on `attendee_profiles` (same transaction). A row exists only while `directory_opt_in` is true. `public_email` is copied only while `show_public_email` is true. Withdrawal, email withdrawal and profile deletion update or remove the row immediately. Read access additionally requires the viewer's and the listed attendee's current eligibility (`private.is_listed_attendee_eligible`), so a stale row of a revoked attendee is never shown. Direct id queries go through the same policy. `directory_consent_at` is set and cleared by `private.maintain_directory_consent`, which also turns `show_public_email` off whenever `directory_opt_in` is false or `public_email` is null (Phase 008), so email sharing never survives a withdrawal. Since Phase 009 it also turns sharing off whenever the contact email changes, so a replacement address is never published without a new consent, and `photo_url` is neither client-writable on profiles nor client-readable in the directory. The client reads only the approved columns (no `photo_url`, `updated_at`), and every directory load re-confirms the viewer's eligibility with `verify_conference_membership`. A failed refresh hides previously loaded listings and details until a later load succeeds.

## Speaker-account links (Phase 013)
`speaker_accounts` has RLS enabled, no policies and no client privileges. Organizers (conference admin, aal2) link only currently eligible verified attendees they choose (no automatic matching) through `admin_*speaker*` functions; links grant nothing else (no eligibility, membership, admin role or consent). The linked attendee reads their own link with `my_speaker_link` only while eligible. Directory speaker identification is a separate, default-off consent set only by the linked attendee (`set_speaker_directory_disclosure`), requiring eligibility, a directory listing and a published speaker; it is reset whenever directory participation ends, including revocation. `attendee_directory.speaker_id` is trigger-maintained. Link and unlink are audited without personal data. Details: SPEAKER_IDENTITY.md.

## Saved People and private notes (Phase 015A.1)
- `saved_contacts` has RLS enabled, no policies and no client privileges; every operation is a `SECURITY DEFINER` function (`search_path = ''`) that uses only `auth.uid()` as the owner. There is no administrator path at any assurance level, no audit record, no notification, and no function that reveals who saved a listing or how many did. Only the owner's own entries and notes are returned, keyed by the opaque directory listing id; account ids of saved people are never returned.
- Ordinary use (list, save, remove, edit notes) requires the caller's current eligibility (`private.user_is_eligible`) and an open directory, and covers only listings whose attendee is currently eligible. Owners keep `clear_saved_contacts` in every state (revoked, directory closed, archived conference).
- Saving never bypasses directory consent: the target must be a current directory listing of the same conference (composite foreign key), not the caller's own. Contact email and speaker badge come from the directory projection at read time, so their withdrawal applies to saved people too.
- Removal: the foreign key to `attendee_directory` cascades, so leaving the directory, deleting the profile or account, or revocation of the registration or membership (which resets participation) deletes the entries and notes permanently; rejoining starts empty. Eligibility lost outside the registration (unconfirmed or changed sign-in email, ban) hides the entry immediately; it is deleted when the registration or membership is revoked or the listing ends. Temporary directory closure hides but keeps entries.
- Concurrency: a save locks the listing (`FOR KEY SHARE`): a concurrent withdrawal either waits and then removes the new entry, or commits first and the save is refused. Note writes and removals name the note version they replace; a stale version is refused (`note_conflict`), never silently overwritten (local two-connection checks).
- Notes are plain text (database-checked length and characters), rendered as text by React (no HTML), and never logged by the client. Notes are not end-to-end encrypted: infrastructure operators with database access (Supabase, trusted operators) can technically read them.

## Offline storage and service worker (Phase 013)
Only public, published content is stored on the device (IndexedDB snapshot built through an anonymous client, all file URLs removed). Never stored: agendas, profiles, directory, saved people and notes, speaker links, registrations, admin data, auth data, signed URLs. The service worker caches only this build's static shell; it ignores non-GET and cross-origin requests (Supabase), never caches error responses or redirects (such as an Access sign-in page), and offline fallback is used only on network failure, never for authorization or server errors. No offline writes. Private pages require a connection. See PWA.md and OFFLINE.md.

## Private information boundaries
Never client-readable: sign-in emails (`auth.users`), registrant records (except to admins), memberships of others, other users' profiles and agendas, account ids in the directory, `resources.storage_path`, organizations. Audit metadata contains no emails, tokens or full profiles (verified by test).

## Helper functions and privilege assumptions
All privileged logic lives in the `private` schema (not exposed through the Data API). `public` contains only two thin `SECURITY INVOKER` RPC wrappers (Phase 005), executable by `authenticated` only. Security definer functions set `search_path = ''` and schema-qualify every reference. `execute` is revoked from `public` and granted only where needed.

| Function | Kind | Granted to | Assumption |
|---|---|---|---|
| `has_mfa()` | invoker | anon, authenticated | Reads only the caller's JWT |
| `is_conference_published(conf)` | definer | anon, authenticated | Reveals only publication status of a conference id |
| `is_conference_admin(conf)` | definer | anon, authenticated | Checks the **caller's** own assignment; no user parameter |
| `user_is_eligible(user, conf)` | definer | nobody | Internal: membership, registrant, published conference, confirmed Auth user, current email match |
| `is_eligible_attendee(conf)` | definer | authenticated | Checks the **caller's** own eligibility; no user parameter |
| `is_listed_attendee_eligible(user, conf)` | definer | authenticated | Answers only when the caller is eligible in that conference, so it cannot be used to probe other conferences |
| `verify_conference_membership(conf)` | definer (private) behind an invoker wrapper (public) | authenticated | Identity and email from `auth.uid()` and `auth.users` only; advisory lock plus row lock; no reassignment, reactivation or admin grants |
| `withdraw_directory_consent(conf)` | definer (private) behind an invoker wrapper (public) | authenticated | Updates only the caller's own profile consent flags |
| `is_email`, `is_http_url`, `is_hex_color`, `is_slug` | immutable invoker | authenticated, service_role | Pure validators used by CHECK constraints |
| Trigger functions (validation, directory sync, consent, audit, `updated_at`, conference-change guard) | definer where they must read or write protected tables | nobody (`execute` revoked) | Fire only as triggers |

Phase 010 functions: `admin_save_session` is `SECURITY INVOKER` (RLS applies). Asset and registration functions are `SECURITY DEFINER` bodies in `private` behind thin `public` wrappers, executable by `authenticated` only; each checks `private.is_conference_admin(conference)` first and never accepts a user id.

Audited events: `conference.created`, `conference.status_changed`, `conference.dates_changed`, `session.created`, `session.schedule_changed`, `session.deleted`, `announcement.published`, `announcement.saved_draft`, `announcement.deleted`, `registrant.added`, `registrant.eligibility_changed`, `registrant.email_changed`, `registrant.removed`, `membership.created`, `membership.status_changed`, `membership.deleted`, `admin.assigned`, `admin.removed`. Phase 010 adds `conference.settings_changed`; `session.updated`, `session.speaker_assigned`, `session.speaker_removed`, `session.speakers_reordered`; `<entity>.created|updated|published|unpublished|deleted` for days, session types, tracks, venues, rooms, speakers, resources, sponsors and information items; `asset.upload_started`, `asset.uploaded`, `asset.removed`; `registrant.name_changed`; `registration_import.completed` (counts only); and registration source changes.

## Testing
pgTAP suites in `supabase/tests/` (shared fixture `fixtures/auth_fixtures.psql`). Each file runs in one transaction and ends in `ROLLBACK`, inserting synthetic, email-confirmed `auth.users` (`@example.test`) and switching identity with `set role anon|authenticated` plus `request.jwt.claims` (including `aal`). Only the integrity suite runs as the table owner, on purpose, to test constraints themselves.

| Suite | Assertions |
|---|---|
| `01_public_content.sql` | 29 |
| `02_eligibility.sql` | 20 |
| `03_agendas.sql` | 16 |
| `04_privacy.sql` | 28 |
| `05_admin.sql` | 38 |
| `06_integrity.sql` | 26 |
| `07_membership_verification.sql` (Phase 005) | 45 |
| `08_agenda_status.sql` (Phase 007) | 9 |
| `09_directory_profiles.sql` (Phase 008) | 38 |
| `10_photos_email_consent.sql` (Phase 009) | 27 |
| `11_admin_content.sql` (Phase 010) | 54 |
| `12_storage_assets.sql` (Phase 010) | 51 |
| `13_registration_imports.sql` (Phase 010) | 67 |
| `14_conference_lifecycle.sql` (Phase 012) | 98 |
| `15_speaker_accounts.sql` (Phase 013) | 99 |

Suite 05 now has 38 assertions. Suites must not assume the development database is empty: it holds a real owner registration and directory listing, so assertions are scoped to the synthetic `@example.test` accounts.

How to run:
- **Without Docker** (current setup): `node scripts/bundle-db-tests.mjs supabase/tests/01_public_content.sql` produces a single script that collects every TAP line into one result set; paste it into the development project's SQL editor (or Supabase MCP `execute_sql`). It always rolls back. Requires the development seed.
- **With a local stack** (future): `supabase test db` runs the same files unchanged.

## Known limitations
- Admin provisioning is a manual trusted operation (see AUTHENTICATION.md); there is no admin recovery flow.
- Admin MFA is enforced per request by the `aal` claim; session lifetime and step-up policy are not configured yet.
- Simultaneous claims from two live connections were not reproduced in tests (single-session harness); the conflict path a losing claim takes is tested.
- Content `select` policies call `security definer` helpers per row; fine at ~250 attendees and ~30 sessions, to be re-measured with real data.
- The directory projection keeps rows for revoked attendees (hidden by policy) until they are edited or deleted.
- Archived conferences are hidden from attendees entirely, including their own agendas' sessions.
- Draft speakers and rooms of a published conference are hidden, but their existence can be inferred from gaps (for example `display_order`); no sensitive data is exposed.
- Phase 010: no malware scanning; file contents are checked in the browser (signature, size, decodability) and the stored object's size and type are compared on the server. A server-side content-signature check would need an Edge Function (not deployed).
- Phase 010: database suites that contain top-level deletes (suite 05) must be run by the owner in the SQL Editor; the Supabase tool's confirmation prompt cannot be answered in the hosted assistant.
- Advisors and tests cover the database only; Auth settings (OTP lifetime, rate limits, redirect URLs), Storage and the Data API's exposed schemas must be reviewed when those are configured.
