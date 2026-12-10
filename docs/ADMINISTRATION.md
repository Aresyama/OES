# Conference administration (Phase 010, extended in 012)

Organizer interface for one or more assigned conferences. Live mode only; the prototype build shows an inert placeholder at `/admin`.

## Access
- `/admin` requires a Supabase Auth session, an assignment in `conference_admins`, and MFA at `aal2` (`AdminRoot`). These states mirror authorization only: every read and write is enforced by Row Level Security (`private.is_conference_admin`, which requires the assignment and `aal2`).
- Assignments are created by the project owner directly in the database. There is no self-service role assignment and no platform-admin UI.
- `/admin` opens the only assigned conference or lists all assigned conferences (name, dates, web address, status; newest first). `/admin/c/:slug/*` refuses conferences the account is not assigned to. Each conference's screens are keyed by conference id, so no page or form state carries over when switching (Account > Switch conference).
- Conference creation (Phase 012) additionally requires a `conference_creators` grant for the source conference's organization; see CONFERENCE_LIFECYCLE.md.
- Admin screens are a separate lazily loaded bundle (`src/pages/admin/adminPages.ts`); attendees never download them.

## Screens (`/admin/c/:slug/…`)
| Path | Purpose |
| --- | --- |
| (overview) | Metrics (shown as "Unavailable", never zero, when a count fails), publication readiness, recent activity |
| `settings` | Identity, dates, time zone, branding and logo, contact, main and additional registration links; publication (publish, return to draft, archive, with consequences listed before confirming); attendee directory open/closed; Next conference (creation authority only) |
| `settings/create-next` | Create next conference wizard (details, configuration with counts, review, create, open); one call to `create_next_conference` with a per-review idempotency key |
| `preview` | Read-only draft preview of schedule, session details, speakers, locations, announcements and information (drafts included, persistent label); no agenda or directory access; separate link to the published attendee app |
| `schedule`, `schedule/:id`, `schedule/new` (`?from=` duplicates as a new draft) | Session list with search and day, type, track, location, publication and schedule-status filters; editor with conference-time-zone entry, daylight-saving handling, room and speaker conflict warnings (explicit "save anyway"), ordered speakers with roles, inline speaker creation, cancel/restore, change announcements |
| `program` | Days, session types, tracks |
| `speakers`, `locations` | Speakers (photos), venues and rooms. Every content list has a search box. The speaker editor has **Linked attendee account** (Phase 013, SPEAKER_IDENTITY.md) |
| `announcements`, `resources`, `sponsors`, `info` | Content; scheduled publication and expiry for announcements; PDFs for resources; logos for sponsors |
| `files` | Uploaded files with usage; unused files can be removed |
| `attendees`, `attendees/import`, `attendees/history` | Registrations, import wizard, import history and sources (see REGISTRATION_IMPORTS.md) |
| `activity` | Latest 200 audit entries (no personal data or content) |

## Behavior
- Every change is confirmed by the database before the screen updates. Forms protect against duplicate submission and unsaved-change loss (in-app navigation and tab close).
- Optimistic concurrency: updates match `updated_at`; a mismatch shows "This item was updated by another organizer…" and keeps the organizer's values.
- Coupled writes use database functions: `admin_save_session` (session plus speakers, atomic), asset and registration functions. Deletion and unpublishing guards live in triggers (published or saved sessions cannot be deleted; items in use cannot be deleted; items used by published sessions cannot be unpublished).
- Error reasons travel in the PostgreSQL error HINT and are mapped to organizer messages in `src/admin/errors.ts`.
- Nothing administrative is stored in browser storage; data lives in component memory only.

## Attendee-side additions (Phase 012)
- Directory closed state: every directory load also reads `conferences.directory_open`; when closed the provider clears listings and pages show the closed message.
- `/account/data` (live only, lazy): `my_conference_data()` plus owner-only withdrawal, agenda clearing and profile deletion for any conference, including draft or archived ones.

## Phase 013 additions
- Speaker-account linking in the speaker editor (`src/admin/components/SpeakerAccountLink.tsx`, `api.listSpeakerLinks/findSpeakerLinkCandidates/linkSpeaker/unlinkSpeaker`): search eligible verified attendees by registration name or email, confirm, remove with confirmation (concurrency-checked).
- Admin screens show an offline notice without a connection; nothing administrative is cached or saved offline. Unsaved forms, uploads and the import wizard hold back app updates (PWA.md).

## Code map
`src/admin/` (API boundary `api.ts`, lifecycle rules and copy `lifecycle.ts`, errors, forms, time zones, schedule rules, readiness, uploads, import parsers) and `src/pages/admin/` (screens). Tests: `src/admin/admin.test.ts`, `src/admin/lifecycle.test.ts`, `src/app/liveAdmin.test.tsx`, `src/app/liveLifecycle.test.tsx`, `src/app/liveMode.test.tsx`; `src/app/liveSpeaker.test.tsx`; database suites `supabase/tests/11–15`. Browser check: `scripts/admin-browser-check.mjs`.
