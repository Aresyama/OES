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
    sessionTypes.ts            Session type ids and labels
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
    useDirectory.ts            Directory query hook (viewer-scoped)
  lib/                         time (Intl time-zone math), ics, storage, cn, initials, supabase
  components/ui/               Design-system components (Phase 002) + Checkbox, TextArea
  components/conference/       SessionCard, AgendaToggle, CalendarExport, AnnouncementCard,
                               AttendeeProfileView, SponsorCard/ResourceCard, ListLinkRow, SignInRequired
  components/layout/           AppShell, ConferenceLayout, ConferenceHeader, Desktop/BottomNavigation,
                               PrototypeBanner, AccountButton, ConferenceMark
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
| `/c/:slug/profile` | Demo profile and directory consent |
| `/c/:slug/more` | More menu |
| `/c/:slug/speakers`, `/speakers/:speakerId` | Speakers |
| `/c/:slug/venues`, `/venues/:venueId` | Venues and maps |
| `/c/:slug/announcements`, `/announcements/:announcementId` | Announcements |
| `/c/:slug/info`, `/sponsors`, `/resources`, `/help` | Supporting sections |
| `/c/:slug/*`, `/c/<unknown>`, `*` | Not-found states |
| `/admin/*` | Admin placeholder (no auth, no functionality) |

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
Schema, RLS and tests: [DATABASE_SCHEMA.md](DATABASE_SCHEMA.md) and [SECURITY_MODEL.md](SECURITY_MODEL.md). The database exists in the development project only; the frontend does not query it yet.

- `src/types/database.generated.ts`: generated row/insert/update types (snake_case, DB shape). `src/lib/supabase.ts` returns a `SupabaseClient<Database>`.
- Frontend domain models in `src/data/types.ts` (camelCase) stay unchanged; prototype ids look like `mock-oes2027`, live ids are database UUIDs. Database rows must never be passed to components directly.

## Integration boundary (next phases)
- Phase 006: complete the schedule (conference-specific session types and labels, schedule status display, track and room details) on top of `createSupabaseDataSource`.
- Phase 007: agenda in `agenda_entries` behind `AgendaContext` (replace `LiveAccountProvider`'s empty agenda).
- Phase 008: `attendee_profiles` and `attendee_directory` behind `ProfileContext` and `listDirectory`; turn `personalFeaturesConnected` on per feature.
- Pages and components consume hooks only and should not need rewriting.

## Testing
Vitest (jsdom) + Testing Library + axe-core; real-browser verification with Playwright + axe (manual, not a project dependency). `npm run check` = typecheck, lint, tests, build.

## Development tooling
Supabase plugin (project scope). Development project `njrhqkhmeipbuqptesyx` holds the Phase 004 schema and the fictional development seed; production `azmszfrkufuforbgnpjn` is untouched (no MCP, auto-deploy off). The app does not connect to either yet. Database tests: `supabase/tests/` (see SECURITY_MODEL.md); `scripts/bundle-db-tests.mjs` bundles a suite for the SQL editor when no local stack is available.
