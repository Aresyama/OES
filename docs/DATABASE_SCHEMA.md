# Database Schema

Postgres 17 on Supabase. Implemented in Phase 004 by the migrations in `supabase/migrations/`, applied only to the development project `njrhqkhmeipbuqptesyx`. Authorization rules are in [SECURITY_MODEL.md](SECURITY_MODEL.md); this document covers structure.

## Conventions
- UUID primary keys (`gen_random_uuid()`), `timestamptz` timestamps, `created_at` / `updated_at` maintained by a trigger (`private.set_updated_at`).
- `text` with `check` constraints instead of Postgres enums (statuses, priorities, kinds), so values can be added by a migration without enum rewrites.
- Every conference-owned table carries `conference_id`. References between conference-owned rows use **composite foreign keys** `(conference_id, x_id) → (conference_id, id)`, so a row can never point at another conference's data. `conference_id` cannot change after insert (`private.prevent_conference_change`).
- Helper functions live in the unexposed `private` schema. No functions in `public`.
- Status vocabulary: content `draft | published | archived`; conferences `draft | published | archived`; organizations `active | archived`.

## Entity overview

```
organizations 1─* conferences 1─* conference_days 1─* sessions *─* speakers (session_speakers)
                              ├─* session_types ──────┤
                              ├─* tracks ─────────────┤ (optional)
                              ├─* venues 1─* rooms ───┘ (optional)
                              ├─* announcements, resources, sponsors, information_items
                              ├─* conference_registrants 1─0..1 conference_memberships *─1 auth.users
                              ├─* conference_admins *─1 auth.users
                              ├─* attendee_profiles 1─0..1 attendee_directory (projection)
                              ├─* agenda_entries *─1 sessions
                              ├─* saved_contacts *─1 attendee_directory (owner's private Saved People)
                              ├─* conference_assets (logo, speaker photos, sponsor logos, documents)
                              ├─* registration_sources 1─* registration_import_batches
                              │       └─* registration_source_observations *─1 conference_registrants
                              └─* audit_log
auth.users 1─0..1 user_profiles
```

## Tables

| Table | Purpose | Key fields and constraints |
|---|---|---|
| `organizations` | Owner of conferences (platform > organization > conference) | `slug` unique; no client access |
| `conferences` | One event | `slug` unique; IANA `time_zone` (validated); `start_date`/`end_date` paired and ordered; published requires dates; `published_at` set automatically; brand colors are hex |
| `conference_days` | Program days | unique `(conference_id, date)` and `(conference_id, day_number)`; date within conference dates |
| `session_types` | Keynote, panel, ... | name unique per conference (case and space insensitive) |
| `tracks` | Thematic tracks | name unique per conference (case and space insensitive) |
| `venues` | Buildings or sites | optional address, lat/long (range checked, paired), `map_url` |
| `rooms` | Spaces in a venue | composite FK to venue |
| `speakers` | Presenters | `featured`, profile links (http/https only) |
| `sessions` | Program items | composite FKs to day and type (required), track and room (optional, set null on delete); `end_at > start_at`; start date must equal the day's date **in the conference time zone**; `status` (publication) separate from `schedule_status` (`scheduled | rescheduled | canceled`; a canceled published session stays visible) |
| `session_speakers` | Session ↔ speaker | PK `(session_id, speaker_id)`; both composite FKs |
| `announcements` | Organizer updates | `priority` information/update/urgent; published requires `published_at`; `expires_at` after publication |
| `resources` | Documents and links | `kind` (external_link, document, evaluation, other), http(s) `url`, `storage_path` (never client-readable); available requires a destination |
| `sponsors` | Sponsor listings | `tier`, logo and website URLs |
| `information_items` | Logistics pages | `category`, `is_pending` |
| `user_profiles` | Account-level name | PK = `auth.users.id` |
| `conference_registrants` | Eligibility list imported from the external registration system | `normalized_email` generated as `lower(btrim(email))`; unique per conference; optional external id (unique per conference); `registration_status` eligible/revoked |
| `conference_memberships` | Link between an account and a registrant record | unique per `(conference_id, user_id)`; a registrant can be claimed once; `active` requires `verified_at` and an eligible registrant |
| `conference_admins` | Conference-scoped administrators | PK `(conference_id, user_id)`; `created_by` |
| `attendee_profiles` | Per-conference attendee profile | unique per `(conference_id, user_id)`; `directory_opt_in` and `show_public_email` default false; `public_email` separate from the sign-in email; `directory_consent_at` maintained by trigger |
| `attendee_directory` | Read-only projection of opted-in profiles | maintained only by trigger; `public_email` present only when the owner chose to show it |
| `agenda_entries` | Personal agenda | PK `(conference_id, user_id, session_id)`; composite FK to session; overlaps allowed |
| `audit_log` | Administrative change history | action, entity, actor, `safe_metadata` (no emails, tokens or profiles); written only by triggers |
| `conference_assets` (Phase 010) | Metadata for files in the private `conference-assets` bucket | `kind` conference_logo/speaker_photo/sponsor_logo/document; `storage_path` = `<conference_id>/<id>`; type, size, dimensions, label; `status` pending/ready. Referenced by `conferences.logo_asset_id`, `speakers.photo_asset_id`, `sponsors.logo_asset_id`, `resources.asset_id` (composite FKs, `on delete restrict`) |
| `registration_sources` (Phase 010) | Named registration sources (for example a DSE export) | name unique per conference; `status_mappings` (status → eligible/revoke/ignore) |
| `registration_import_batches` (Phase 010) | One committed import | source, idempotency key, file label, rows read, `counts` (numbers only) |
| `conference_creators` (Phase 012) | Conference-creation authority per organization | PK `(organization_id, user_id)`; written only by trusted operators; users read their own rows |
| `conference_creation_requests` (Phase 012) | Idempotency record of each completed `create_next_conference` | PK `idempotency_key`; user, source, new conference, parameter fingerprint, result; no client access |
| `speaker_accounts` (Phase 013) | Link between a speaker record and an account in one conference | PK `(conference_id, speaker_id)`, unique `(user_id, conference_id)`; composite FK to speakers (cascade); `directory_disclosure` default false, `disclosure_consent_at` by trigger; RLS, no client privileges (functions only). See SPEAKER_IDENTITY.md |
| `saved_contacts` (Phase 015A.1) | Saved People: an attendee's private saved directory listings and notes | PK `(conference_id, owner_user_id, target_profile_id)`; composite FK `(conference_id, target_profile_id)` → `attendee_directory (conference_id, attendee_profile_id)` **on delete cascade**; owner FK to `auth.users` cascade; optional `note` (plain text, 1–1000 characters, not blank, no control characters other than tab and line breaks); `note_version` (optimistic concurrency); no copied profile data. RLS on, no policies, no client privileges (functions only). Guard trigger: no self-save, ownership/conference/target immutable. Not audited |
| `registration_source_observations` (Phase 010) | Last status a source reported for a registrant | PK `(source_id, registrant_id)`; first and last batch |

Phase 010 columns: `conferences.registration_links` (labeled additional links, validated) and `logo_asset_id`; `sessions.first_published_at`; `conference_registrants.full_name`, `access_source`, `revoked_reason`, `decided_at`, `decided_by`, `source_registered_at`; `resources.asset_id`, `speakers.photo_asset_id`, `sponsors.logo_asset_id`.

Phase 012 column: `conferences.directory_open` (default true; administrators may update it).

Phase 013 column: `attendee_directory.speaker_id` (published speaker id of a consenting linked attendee; trigger-maintained; FK `on delete set null (speaker_id)`).

Generated TypeScript types: `src/types/database.generated.ts` (kept separate from the frontend domain models in `src/data/types.ts`; a drift test fails when migrations add or drop a table without regenerating).

## Publication model
A public row must be `published` **and** belong to a published conference. Sessions are public only when their day, type, track (if any) and room (if any, plus its venue) are visible too; speaker links only when both ends are visible. Announcements are additionally time-gated (`published_at <= now() < expires_at`). Publishing a session that references an unpublished day, type, track, room or venue is rejected. Draft and archived conferences expose nothing.

## Isolation
Composite foreign keys enforce same-conference relationships at the database level for rooms, sessions, session speakers, memberships, directory rows and agenda entries. Cross-organization access is impossible because every policy is conference-scoped and conferences belong to exactly one organization.

## Registration and membership
Registration happens externally. Organizers (or a future trusted import) load `conference_registrants`. A signed-in account becomes an eligible attendee only through an **active, verified membership** linked to an **eligible** registrant of a **published** conference, while its confirmed Auth email still matches the registration. Memberships are created only by `public.verify_conference_membership` (Phase 005); clients cannot create or change them. Revoking either the registrant or the membership removes eligibility immediately.

Phase 008: `show_public_email` is forced false by the consent trigger unless `directory_opt_in` is true and `public_email` is set.

Phase 009 (`20261205212238_disable_profile_photos_renew_email_consent`): the trigger also forces `show_public_email` false on any update that changes `public_email` (including clearing it), so a new address needs a separate consent write. Client roles can no longer insert or update `attendee_profiles.photo_url` or select `attendee_directory.photo_url` (columns and any data kept; photographs are disabled until secure storage exists).

RPCs (Phase 005): `verify_conference_membership(p_conference_id) returns text` and `withdraw_directory_consent(p_conference_id) returns void`, both `authenticated` only.

## Administration rules (Phase 010)
- Sessions: once published, a session can be canceled but never deleted; a session saved in any agenda is never deleted; moving the time or room of a previously published session marks it Rescheduled; ids never change. `admin_save_session` saves a session and its ordered speakers atomically with an `updated_at` concurrency check.
- Records used by sessions (days, types, tracks, rooms, venues, speakers) cannot be deleted, and records used by published sessions cannot be unpublished (triggers).
- Announcements: "publish now" uses the database clock; published urgent notices need an expiration.
- Registrations: clients have no direct write privilege; `admin_add_registrant`, `admin_update_registrant`, `admin_set_registrant_access`, `admin_preview_registration_import` and `admin_commit_registration_import` are the only write paths (details in REGISTRATION_IMPORTS.md).
- Files: `admin_create_asset`, `admin_finalize_asset`, `admin_forget_asset`, `admin_list_assets` (details in STORAGE.md).
- Machine-readable error reasons are returned in the error HINT.

## Lifecycle (Phase 012)
- `create_next_conference(source, idempotency_key, name, short_name, slug, start_date, end_date, time_zone, options)`: `SECURITY DEFINER` body in `private`, invoker wrapper in `public`, `authenticated` only. Requires aal2, admin of the source and a `conference_creators` row for its organization. Creates a draft conference in the source's organization, one draft day per date, the selected copies (new ids, venue map for rooms, information as drafts), the creator's admin assignment, an audit event and the request record, in one transaction. Serialized per key and per slug with advisory locks; same key returns the stored result (`replayed`), a different payload with the same key is refused. Reasons in HINT: `not_authorized`, `invalid_*`, `rooms_need_venues`, `slug_taken`, `idempotency_mismatch`.
- Directory: the `attendee_directory` select policy also requires `private.is_directory_open(conference)`.
- Triggers `conference_registrants_reset_directory` and `conference_memberships_reset_directory`: a revocation (registrant or membership) or membership deletion sets `directory_opt_in` and `show_public_email` false for that account's profile in that conference.
- `my_conference_data()`: the caller's own profiles and agenda counts per conference, any conference status.

## Saved People (Phase 015A.1)
Functions (definer bodies in `private`, invoker wrappers in `public`, `authenticated` only): `list_saved_contacts(conference)` (listing id, own note, version; visible listings only), `save_contact(conference, listing)` (idempotent; locks the listing `FOR KEY SHARE`), `remove_saved_contact(conference, listing, expected_note_version default null)`, `set_saved_contact_note(conference, listing, note, expected_version)` (blank deletes the note), `clear_saved_contacts(conference)` (owner cleanup, any state). The first four require current eligibility and an open directory. Reasons in HINT: `not_eligible`, `directory_closed`, `unavailable`, `not_saved`, `cannot_save_self`, `note_conflict` (SQLSTATE 40001), `note_too_long`, `note_invalid`. `my_conference_data()` adds `saved_contact_count`. `create_next_conference` copies nothing from it. `attendee_directory` gained unique constraint `(conference_id, attendee_profile_id)` (replaces the equivalent non-unique index).

## Privacy boundaries
- Registrant emails and memberships are never readable by attendees.
- Full `attendee_profiles` rows are readable only by their owner; other attendees see the `attendee_directory` projection, which omits account ids and includes `public_email` only with explicit consent.
- Saved People and notes are readable only by their owner, through functions (not by admins, not by the saved person).
- Agendas are readable only by their owner (not by admins). Canceled sessions cannot be newly saved; entries saved earlier remain until the owner removes them or the session is deleted (cascade).
- Sign-in emails live only in `auth.users`.
- Speaker-account links are readable only through `my_speaker_link` (own link, while eligible) and the admin functions (registration name and email, never account ids).

## Migrations
| File | Content |
|---|---|
| `20261201232132_core_organizations_conferences.sql` | `private` schema, validators, organizations, conferences |
| `20261201232208_conference_content.sql` | days, types, tracks, venues, rooms, speakers, sessions, session speakers, announcements, resources, sponsors, information |
| `20261201232235_users_registration_membership.sql` | user profiles, registrants, memberships, admins |
| `20261201232236_attendee_profiles_agendas.sql` | attendee profiles, directory projection, agenda entries |
| `20261201232406_authorization_rls.sql` | helpers, audit log, grants, RLS policies |
| `20261201232453_integrity_triggers_indexes.sql` | validation, directory sync and audit triggers, indexes |
| `20261201233448_grant_validation_helpers.sql` | execute grants on CHECK validators (fix found by tests) |
| `20261205012621_membership_verification.sql` | identity-bound eligibility (`private.user_is_eligible`), membership verification and consent withdrawal (Phase 005) |
| `20261205013141_rpc_invoker_wrappers.sql` | privileged RPC bodies moved to `private`; public `SECURITY INVOKER` wrappers |
| `20261205183304_agenda_excludes_canceled_sessions.sql` | agenda insert policy also requires `schedule_status <> 'canceled'` (existing entries kept) |
| `20261205203052_email_consent_requires_directory.sql` | consent trigger turns email sharing off without directory participation or a contact email |
| `20261205212238_disable_profile_photos_renew_email_consent.sql` | photo columns closed to clients; email change renews consent (Phase 009) |
| `20261209180603_phase010_admin_content.sql`, `20261209185615_phase010_a_admin_content.sql` | empty placeholders recorded on dev by mistake (no schema effect) |
| `20261209190000_phase010_admin_content_schema.sql` | registration links, session publication history and guards, dependency guards, announcement rules, `admin_save_session`, content audit (Phase 010) |
| `20261209190100_phase010_conference_assets.sql` | `conference_assets`, private bucket and Storage policies, asset references and RPCs |
| `20261209190200_phase010_registration_management.sql` | registrant metadata, sources, import batches and observations, registration RPCs; direct registrant writes revoked |
| `20261209193934_phase010_conference_logo_fk_index.sql` | covering index for the conference logo foreign key (performance advisor) |

| `20261209230000_phase012_conference_lifecycle.sql` | conference-creation authority, idempotent `create_next_conference`, `directory_open` and directory policy, revocation resets directory participation, `my_conference_data` (Phase 012) |
| `20261210010000_phase013_speaker_accounts.sql` | `speaker_accounts`, directory speaker identification and its consent, link and disclosure functions, audit (Phase 013) |
| `20261212170000_phase015a1_saved_contacts.sql` | `saved_contacts`, guard trigger, Saved People functions, `my_conference_data.saved_contact_count`, directory composite unique key (Phase 015A.1) |
| `20261210190000_phase014_security_hardening.sql` | administrator MFA at most 8 hours old (`private.admin_mfa_max_age`, `has_mfa`), `conference_assets` validation columns and states (existing ready files `legacy_unverified`), `admin_asset_validation_target`, service-role-only `service_record_asset_validation`, finalize, new references and signing require a server check (Phase 014; STORAGE.md) |

Workflow: create a new migration file (never edit an applied one), apply it to the development project, record it under the version Supabase assigns, regenerate types, rerun the database tests and advisors. Production is provisioned from these files later, with owner approval.

## Development seed
`supabase/seeds/development.sql` is generated from the prototype sample data by `src/prototype/devSeed.ts` (regenerate with `UPDATE_DEV_SEED=1 npx vitest run src/prototype/devSeed.test.ts`; a test fails if the file is stale). Content: the fictional OES 2027 demonstration conference (3 days, 30 sessions, 6 speakers, announcements, resources, placeholder sponsors, information) plus draft/expired fixtures, and a second organization with a published isolation conference, a draft conference and an archived conference. It contains no people, registrants, accounts or emails.

- Idempotent: deterministic UUID v5 ids computed in SQL and `on conflict do update`.
- Never automatic: `supabase/config.jsonc` has seeding disabled, and the Supabase GitHub integration ignores seed files for production deployments.
- Apply manually, development project only: paste the file into the SQL editor of `njrhqkhmeipbuqptesyx` (or Supabase MCP `execute_sql`).
