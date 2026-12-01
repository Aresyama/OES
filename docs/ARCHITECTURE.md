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

## Prototype isolation
`prototypeEnabled` (`VITE_ENABLE_PROTOTYPE !== 'false'`) gates sample data, demo sign-in and the banner; when false the data source returns empty content and sign-in is unavailable. `prototypeToolsEnabled` additionally requires `import.meta.env.DEV`, so the time simulator is absent from production builds.

## Responsive shell
- Bottom navigation switches to a single "Menu: {current}" button opening a dialog with all five destinations when the viewport is narrower than 19em (relative to the user's default text size, e.g. 150 to 200% text on phones). Labels are never truncated and text is never reduced.
- `overflow-wrap: anywhere` on body, wrapping badges and tabs prevent horizontal scrolling at enlarged text.
- Desktop: left sidebar (>= md) with account summary.

## Future Supabase integration boundary
Replace `prototypeDataSource` with a Supabase implementation of `ConferenceDataSource` (same method signatures), replace `DemoAuthProvider` with Supabase Auth plus attendee eligibility, and replace agenda/profile storage with RLS-protected tables. Pages and components consume hooks only and should not need rewriting.

## Testing
Vitest (jsdom) + Testing Library + axe-core; real-browser verification with Playwright + axe (manual, not a project dependency). `npm run check` = typecheck, lint, tests, build.

## Development tooling
Supabase plugin (project scope). Development project `njrhqkhmeipbuqptesyx`; production `azmszfrkufuforbgnpjn` (no MCP, auto-deploy off). Neither is used by the app yet.
