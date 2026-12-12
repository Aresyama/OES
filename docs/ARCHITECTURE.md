# Architecture

## Overview
Static single-page React app (Vite build) for a static host. Planned backend: Supabase (Postgres, Auth, Storage) with authorization enforced by Row Level Security. Phase 003 runs entirely in the browser on fictional prototype data; nothing calls Supabase.

## Source layout
```
src/
  app/routes.tsx               Route table (root layout = AppProviders)
  conference/                  Conference config model, mock config, repository, context, theme, paths
  config/                      Platform config (appConfig), attendee navigation
  content/pageCopy.ts          Event-neutral interface copy
  data/
    types.ts                   Entity types (database-shaped, id references, ISO 8601 + offset)
    sessionTypes.ts            Prototype-only session types (live types come from the database)
    publicContent.ts           Restricts a content bundle to the published relationship graph
    dataSource.ts              ConferenceDataSource interface + prototype implementation
    selectors.ts               Pure functions: indexing, filtering, grouping, conflicts, time state
    dayFormat.ts               Day labels
  prototype/
    prototypeConfig.ts         Prototype flag, dataset registry, demo identity, default demo profile
    oes2027Sample.ts           FICTIONAL sample content, attendees, preview moments
    devSeed.ts                 Generates supabase/seeds/development.sql from the sample content
  types/database.generated.ts  Generated Supabase types (do not edit)
  state/
    AppProviders.tsx           Root layout: live-region announcer + simulated auth
    ConferenceProviders.tsx    Clock, content loading, own profile, agenda, sign-in/account dialogs
    contexts.ts                Context objects and hooks
    localStore.ts              useSyncExternalStore store over localStorage
    agendaStorage.ts           Storage keys and agenda helpers
    (directory state: src/directory/DirectoryProvider.tsx; own profile: src/profile/)
  lib/                         time (Intl time-zone math), ics, storage, cn, initials, supabase
  components/ui/               Design-system components (Phase 002) + Checkbox, TextArea
  components/conference/       SessionCard, AgendaToggle, CalendarExport, AnnouncementCard,
                               AttendeeProfileView, SponsorCard/ResourceCard, ListLinkRow, SignInRequired
  components/layout/           AppShell, ConferenceLayout, ConferenceHeader, Desktop/BottomNavigation,
                               PrototypeBanner, AccountButton, ConferenceMark
  admin/                       Phase 010 organizer logic: api.ts (only Supabase boundary for admin), errors,
                               forms, zonedTime, schedule rules, readiness, uploads, import/ (xlsx, csv,
                               mapping), components/ (EntityManager, RecordForm, AssetField, common)
  pages/admin/                 AdminRoot (sign-in, assignment, MFA gate), AdminConferenceLayout, Conference,
                               Content, Schedule and Registration pages; adminPages.ts is the lazy entry
  pages/attendee/              Home, Schedule, SessionDetail, MyAgenda, Attendees, AttendeeDetail,
                               Profile, More, SpeakerPages, InfoPages (venues, announcements, info,
                               sponsors, resources, help), NotFound
```

## Routes
| Path | Page |
|---|---|
| `/` | Redirect to `/c/oes2027` (demo) |
| `/schedule`, `/agenda`, `/attendees`, `/more` | Phase 1 redirects |
| `/c/:slug` | Home (before / during / after states) |
| `/c/:slug/schedule?day=&q=&track=&type=` | Schedule (state in URL) |
| `/c/:slug/sessions/:sessionId` | Session details |
| `/c/:slug/my-agenda` | Personal agenda |
| `/c/:slug/attendees`, `/attendees/:attendeeId` | Directory (signed-in only) |
| `/c/:slug/profile` | Own profile, directory and email consent, preview, removal |
| `/c/:slug/more` | More menu |
| `/c/:slug/speakers`, `/speakers/:speakerId` | Speakers |
| `/c/:slug/venues`, `/venues/:venueId` | Venues and maps |
| `/c/:slug/announcements`, `/announcements/:announcementId` | Announcements |
| `/c/:slug/info`, `/sponsors`, `/resources`, `/help` | Supporting sections |
| `/c/:slug/*`, `/c/<unknown>`, `*` | Not-found states |
| `/admin`, `/admin/c/:slug/*` | Conference administration (live mode, lazy bundle; see ADMINISTRATION.md). Prototype builds show an inert placeholder |
| `/account/data` | Live only, lazy: the signed-in account's own profiles, listings and agendas in every conference, with withdrawal and deletion (Phase 012) |

Path helpers: `conferencePath(slug, section)` and `entityPath.session|speaker|venue|announcement|attendee(slug, id)`.

## Data architecture
- Entities: Conference (config), ConferenceDay, Session, SessionType, Track, Speaker, SessionSpeaker, Venue, Room, AttendeeProfile, PersonalAgendaEntry, Announcement, Resource, Sponsor, ConferenceInformationItem.
- Public content for a conference loads as one `ConferenceContent` bundle via `ConferenceDataSource.loadContent(conferenceId)` (async), then `indexContent()` builds lookup maps (by id, speakers by session, sessions by speaker). Pages read it with `useConferenceData()` and pure selectors.
- Directory profiles are not in the public bundle. They come from `listDirectory(conferenceId, viewer)`, which returns `requires-verified-attendee` for guests and only opted-in profiles for attendees (RLS equivalent).
- Real conference config (`mockConferences.ts`) stays separate from fictional content (`prototype/`). Official dates, logo, registration URL and contact remain null.

## Time handling
Session times are ISO 8601 with offset (generated with `toZonedIso`). Display uses `Intl` with the conference `timeZone`. Conference phase (`before`/`during`/`after`/`unscheduled`) compares `now` with midnight of the first day and of the day after the last day, both in the conference zone. Nothing assumes three days, California or Pacific Time.

Clock: `useClock().now` is real time (refreshed every 30 s). In development builds only, the prototype banner offers "Preview time" moments from the dataset; system time is never changed.

## State and persistence
- Simulated auth: `useDemoAuth()`; session stored at `conferenceapp:prototype:v1:demo-session`. Only the fictional demo user (Sam Carter) is recognized.
- Agenda: `conferenceapp:prototype:v1:agenda:{conferenceId}:{userId}` (PersonalAgendaEntry[]). Guests have no agenda; signing out keeps stored data under the demo key but nothing is shown to guests.
- Profile: `conferenceapp:prototype:v1:profile:{conferenceId}:{userId}`; default from `defaultDemoProfile()` (directory opt-in false).
- `localStore.ts` caches values and notifies subscribers, so every Add/Remove control and page updates together.
- Live region (`useAnnounce`) announces agenda changes, consent changes, saves, sign-in/out and downloads.
- Local storage is prototype-only and not secure.

## Agenda conflicts
Two sessions conflict when `startA < endB && startB < endA`. Adjacent sessions (one ends as the other begins) do not conflict. Adding overlapping sessions is allowed; the warning and the overlapping titles show on session details, schedule cards and My Agenda (text + icon).

## Calendar export
`lib/ics.ts` builds RFC 5545 files: UTC `DTSTART/DTEND`, `DTSTAMP`, UID `{sessionId}@{slug}.conferenceapp`, escaped text, 75-octet line folding, CRLF. Single session or whole agenda, downloaded as a Blob. The interface states that exports reflect the schedule at download time.

## App modes and prototype isolation
`src/config/appMode.ts`: build-time `VITE_APP_MODE` (`prototype` or `live`); default prototype on the dev server and in tests, live in every build. `prototypeEnabled` derives from it; the sample datasets are additionally gated by a literal `import.meta.env` expression inside `prototypeConfig.ts` so the bundler drops them from live builds (cross-module constants are not folded; `package.json` `sideEffects` allows the removal; verified on the built bundle). `prototypeToolsEnabled` (time simulator) additionally requires the dev server or `VITE_ENABLE_PROTOTYPE_TOOLS=true`. `personalFeaturesConnected` (`src/config/features.ts`) is true only in prototype mode: live mode hides agenda controls and shows "Not available yet" for My Agenda, Attendees and My Profile. Live mode without valid Supabase configuration renders `ConfigurationErrorPage` and nothing else. The demo identity is client-only and carries no database authorization. Details: [AUTHENTICATION.md](AUTHENTICATION.md).

## Live mode (Phase 005)
- `AppProviders` mounts `LiveAuthProvider` (Supabase Auth) in live mode; `DemoAuthProvider` stays mounted but disabled.
- `ConferenceLayout` resolves the conference with `useConferenceBySlug`: the mock config in prototype mode, `conferences` by slug (RLS) in live mode, with loading, not-found and retry states.
- `ConferenceProviders` picks the data source (`prototypeDataSource` or `createSupabaseDataSource`, cached per client) and, in live mode, wraps pages in `ConferenceAccessProvider` (membership RPC and own admin assignment) and `LiveAccountProvider` (sign-in, verification-result and account dialogs through the existing `SignInPromptContext`).
- `src/data/liveMappers.ts` maps generated row types to the domain models explicitly; components never receive database rows. Failures surface as errors and never fall back to local content.
- `/admin` renders `AdminPage` (sign-in, assignment check, TOTP MFA) in live mode and the inert placeholder in prototype mode.
- The CSP `connect-src` allows only the development Supabase origin.

## Responsive shell
- Bottom navigation switches to a single "Menu: {current}" button opening a dialog with all five destinations when the viewport is narrower than 19em (relative to the user's default text size, e.g. 150 to 200% text on phones). Labels are never truncated and text is never reduced.
- `overflow-wrap: anywhere` on body, wrapping badges and tabs prevent horizontal scrolling at enlarged text.
- Desktop: left sidebar (>= md) with account summary.

## Database (Phase 004)
Schema, RLS and tests: [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) and [SECURITY_MODEL.md](SECURITY_MODEL.md). The database exists in the development project only; live builds read it through `createSupabaseDataSource`.

- `src/types/database.generated.ts`: generated row/insert/update types (snake_case, DB shape). `src/lib/supabase.ts` returns a `SupabaseClient<Database>`.
- Frontend domain models in `src/data/types.ts` (camelCase) are the only shapes components see; prototype ids look like `mock-oes2027`, live ids are database UUIDs. Database rows must never be passed to components directly.

## Live public content (Phase 006)
- **Published only, for everyone.** Administrators' RLS policies also return drafts, so `createSupabaseDataSource` filters `status = 'published'` on every content table and on the conference (`loadLiveConference` too), limits announcements to their publication window (`published_at <= now`, not expired), and `restrictToPublishedGraph()` drops rooms in unpublished venues, sessions whose day, type, track or room is not published, and speaker links to hidden sessions or speakers. The attendee interface therefore shows exactly what an anonymous visitor sees. Administrative previews are a later phase.
- **All or nothing.** Any failed table request rejects the whole load (`LiveDataError`); a conference that a successful response shows is no longer published raises `ConferenceUnavailableError`. Live mode never falls back to prototype data.
- **Session types and tracks** are conference-configured: `Session.typeId` is the database id, labels come from `ConferenceContent.sessionTypes` (`sessionTypeLabel(index, id)`), filter options are the configured types that have sessions, in `display_order`. URL filters use database ids. The prototype keeps its own fixed type ids in `sessionTypes.ts`. Featured speakers come from `speakers.featured` and featured, non-canceled sessions.
- **Schedule status** (`Session.scheduleStatus`): canceled sessions stay listed with a "Canceled" badge (icon and text) and a detail-page notice, and are excluded from Happening now, Coming up next, next-agenda, overlap warnings and calendar export; rescheduled sessions show their current database time and place with a "Rescheduled" badge. No previous times are invented.
- **Refresh** (`src/state/useContentSnapshot.ts`, used by `ConferenceDataProvider`): loads on mount; in live mode refreshes every 60 s while the tab is visible, on return to a visible tab when the last success is 60 s old or more, and on the `online` event; attendees can refresh on Schedule and Announcements (`RefreshControl`). One request at a time; a generation counter discards responses from a previous conference or signed-in user. Background refreshes swap the snapshot in place (URL filters, selected day and scroll survive). A failed refresh keeps the last valid snapshot and shows `StaleContentBanner` ("Unable to refresh conference information. Some details may have changed.", last update time in the conference time zone, Retry). An initial failure shows an error with retry, never empty content. No Realtime. Phase 013 adds saved offline snapshots (OFFLINE.md).
- **Announcements** are filtered against the clock on every render as well, so an expired announcement stops appearing even if refreshing fails.
- **Venues** show published address, accessibility and parking notes, a map link (validated http(s) `map_url`) and a directions link built only from published coordinates or street address. `ExternalLink` and `safeHttpUrl` (`src/lib/url.ts`) open validated external addresses with `noopener noreferrer`.

## Live personal agenda (Phase 007)
- **Data:** `src/agenda/useLiveAgenda.ts` reads and writes `agenda_entries` for one conference and the signed-in user (generated types; owner-only RLS is the boundary, no elevated credentials). `LiveAgendaProvider` (mounted by `LiveAccountProvider`) exposes it through the existing `AgendaContext`; session details come from the published content by stable session id, so schedule changes show up in the agenda automatically. Nothing is written to browser storage, and prototype agendas are never copied.
- **Status** (`AgendaValue.status`): `guest`, `checking` (access or agenda loading), `ready` (eligible), `restricted` (signed in without eligibility: saved entries can be reviewed and removed, nothing can be added), `error` (initial load failed; never shown as empty).
- **Writes** are per entry and optimistic: a pending overlay (button shows "Saving…"/"Removing…", `aria-busy`, repeated clicks ignored) over the confirmed server set. Success confirms; failure drops the overlay (restoring the previous state), shows the specified message next to the control and in the live region, and reloads to reconcile (covers lost responses). A duplicate insert (`23505`) and a delete of a missing row count as success. A refused insert (`42501`) also re-checks conference access.
- **Refresh:** on sign-in or conference change, on return to the tab after 60 s, on `online`, on the My Agenda Refresh button, and alongside each successful public-content refresh when the agenda is 55 s old (no separate polling). A load that began before a write finished is discarded and repeated; responses for a previous user or conference are ignored; on sign-out the agenda disappears immediately.
- **Pending save before sign-in:** the save request is held in memory by `LiveAccountProvider` and runs only when access becomes `eligible`; it re-checks that the session is still published and not canceled (or explains why it was not added) and is dropped if the dialog is dismissed or access is refused.
- **Availability:** canceled sessions stay in the agenda with a label and a Remove control but are excluded from conflicts, recommendations and export; saved entries whose session is no longer public appear as a generic "No longer available" item with Remove, never with draft details.
- **Feature gates** (`src/config/features.ts`): `agendaConnected`, `directoryConnected`, `profilesConnected` (all on in both modes since Phase 008).

## Conference administration (Phase 010)
- **Gate:** `AdminRoot` requires a session, a `conference_admins` row and `aal2`; it only mirrors authorization, which RLS and the trusted functions enforce.
- **Data:** admin screens call `src/admin/api.ts` directly (no shared cache with the attendee data source) and keep everything in component memory; `useAdminLoad` reloads after each confirmed write. Updates match `updated_at` (optimistic concurrency); coupled writes use RPCs (`admin_save_session`, asset and registration functions). Error HINT reasons map to organizer messages in `src/admin/errors.ts`.
- **Generic screens:** `EntityManager` + `RecordForm` drive list/create/edit/publish/delete for program, speakers, locations, announcements, resources, sponsors and information from field definitions (`src/admin/forms.ts`). Schedule, settings, files and registrations have dedicated pages.
- **Time:** organizers enter wall-clock times in the conference time zone; `src/admin/zonedTime.ts` converts them (nonexistent and repeated daylight-saving times are flagged).
- **Files:** `src/admin/uploads.ts` pre-checks in the browser, registers, uploads to the exact pending path, asks the Edge Function `validate-conference-asset` for the trusted check (Phase 014) and finalizes; the attendee data source signs referenced files with `createSignedUrls` (15 minutes, cached in memory in `src/lib/assetUrls.ts`). See STORAGE.md.
- **Imports:** XLSX/CSV parsed in the browser (`src/admin/import/`), only five mapped fields sent to `admin_preview_registration_import`, then `admin_commit_registration_import` with the preview token. See REGISTRATION_IMPORTS.md.
- **Bundle:** live routes load admin screens with React Router `lazy`; attendees never download them.

## Conference lifecycle (Phase 012)
- Conference selection lists assignments with dates and status; the conference layout is keyed by conference id. `AdminRoot` also loads the account's `conference_creators` organizations (failure only hides the creation option).
- Create next conference: `src/pages/admin/LifecyclePages.tsx` (wizard, directory and next-conference settings sections) over `api.createNextConference` (one RPC; idempotency key regenerated whenever details change, kept across retries). Rules and copy in `src/admin/lifecycle.ts`.
- Directory availability: `ConferenceDataSource` directory results gain `closed`; the live source reads `conferences.directory_open` with every load; `DirectoryProvider` clears listings and reports status `closed`. See CONFERENCE_LIFECYCLE.md.

## Installable app, offline access and speaker linking (Phase 013)
- PWA: manifest generated per install brand (`pwa/installBrandPlugin.ts`, `branding/`, Phase 014), custom service worker emitted by `pwa/serviceWorkerPlugin.ts` from `pwa/service-worker.js` (explicit precache list of this build's shell, no runtime caching, cross-origin and non-GET ignored). `src/pwa/pwaState.ts` (`initPwa` in `main.tsx`) registers it in production, tracks install prompts and waiting updates; `AppUpdateBanner` in `AppProviders`; `useUnsavedWork` holds back updates. Details: PWA.md.
- Offline: `src/offline/` (policy, snapshot build and validation, IndexedDB store, public loader with `getPublicSupabaseClient`, `OfflineProvider` per conference). `useConferenceBySlug` and `useContentSnapshot` fall back to a valid saved snapshot only on connectivity errors (`LiveDataError.network`, `isConnectivityError`) and retry every 30 s and on `online`. `OfflineBanner` in `AppShell`; private routes wrapped by `online()` in `routes.tsx` (`OnlineRequired`). Details: OFFLINE.md.
- Speaker linking: `src/speaker/` (`LiveSpeakerLinkProvider` over `my_speaker_link`, inside `ConferenceProviders` in live mode; prototype has no links), `MyPresentationsPage`, `profile/SpeakerSection`, admin `SpeakerAccountLink` (rendered through `EntityManager`'s `editorExtra`). Directory rows carry `speakerId`. Details: SPEAKER_IDENTITY.md.

## Saved People (Phase 015A.1)
- Database: `saved_contacts` (no client privileges) reached only through `list_saved_contacts`, `save_contact`, `remove_saved_contact`, `set_saved_contact_note`, `clear_saved_contacts`; lifecycle by composite FK to `attendee_directory` with `ON DELETE CASCADE`. DATABASE_SCHEMA.md.
- Frontend: `src/directory/savedContactsApi.ts` (Supabase and in-memory prototype implementations; maps error hints, never logs note text), `SavedContactsProvider` (inside the directory provider, reloads with each directory load, hides entries whose listing is not visible, optimistic pending state, stale-read guard, memory only, keyed by conference and user). `useSavedContacts()` in `src/state/contexts.ts`.
- UI: `AttendeeCard`, `SaveStarButton`, `PrivateNoteEditor`, shared `UnsavedChangesGuard` (`src/components/conference/`); Attendees tabs via `?view=saved`; copy in `src/content/savedPeopleCopy.ts`.

## Integration boundary (next phases)
- Phase 008: `ProfileContext` (status, profile, `saveDetails`, `setDirectoryConsent`, `setEmailConsent`, `deleteProfile`) is provided by `LiveProfileProvider`/`useLiveProfile` (Supabase) or the demo provider (browser storage, fictional). `DirectoryContext` comes from `DirectoryProvider` over `ConferenceDataSource.listDirectory`/`getDirectoryProfile` in both modes. In live mode they mount inside `ConferenceAccessProvider` and above `LiveAccountProvider`; all state is keyed by conference and user and held in memory only.
- Pages and components consume hooks only and should not need rewriting.

## Testing
Vitest (jsdom) + Testing Library + axe-core; real-browser verification with Playwright + axe (manual, not a project dependency). `npm run check` = typecheck, lint, tests, build.

## Development tooling
Supabase plugin (project scope). Development project `njrhqkhmeipbuqptesyx` holds the Phase 004 schema and the fictional development seed; production `azmszfrkufuforbgnpjn` is untouched (no MCP, auto-deploy off). Live builds connect only to the development project. Database tests: `supabase/tests/` (see SECURITY_MODEL.md); `scripts/bundle-db-tests.mjs` bundles a suite for the SQL editor when no local stack is available. `scripts/admin-browser-check.mjs` runs Playwright + axe over the admin screens of a local live build with intercepted Supabase requests; `scripts/pwa-browser-check.mjs` checks installability, Cache Storage, IndexedDB, offline launch, reconnection and updates the same way.

## Production hardening (Phase 014)
- Build plugins (`vite.config.ts`): `installBrandPlugin` (manifest, icons, `%BRAND_*%` placeholders in `index.html` from `branding/<VITE_INSTALL_BRAND>/`), `securityHeadersPlugin` (`deploy/`, generates `dist/_headers` with the build's Supabase origin and optional Turnstile), `serviceWorkerPlugin` (precaches the brand files too). Hosted release builds (Cloudflare Pages, any branch but `development`) first pass `deploy/releaseGuard.ts` (explicit brand, live mode, non-development Supabase, no sample-data or prototype flags); `scripts/verify-release-build.mjs` inspects a finished build. BRANDING.md, SECURITY_REVIEW.md, RELEASE_CANDIDATE.md.
- Auth: `src/auth/CaptchaChallenge.tsx` (`useCaptcha`, Turnstile loader `turnstile.ts`) in `SignInFlow`; `authErrors.ts` classifies per-email and per-network limits, CAPTCHA, offline and outages; `LiveAuthProvider` exposes `mfaVerifiedAt` from the token (`mfaToken.ts`). AUTHENTICATION_CAPACITY.md.
- Administration: `src/admin/AdminSessionGuard.tsx` wraps the admin outlet (30-minute inactivity lock, 8-hour verification prompt; constants in `adminSession.ts`); `classifyAdminError` reports 5xx as temporarily unavailable.
- Edge Function `supabase/functions/validate-conference-asset/` (pure validator `fileValidation.ts`, also unit-tested from Vitest).
- Outage copy: `src/content/serviceCopy.ts` used by `ConferenceLayout` and `ConferenceProviders`.
- Operational scripts: `scripts/local-db/` (rebuild, concurrency checks, restore rehearsal), `scripts/perf-a11y-browser-check.mjs`, `scripts/derive-oes-brand-assets.py`.
