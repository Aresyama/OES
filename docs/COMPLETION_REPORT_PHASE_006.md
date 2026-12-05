# Completion Report: Phase 006, Live Conference Schedule and Public Content

Date: 2026-12-05. Branch `development`, commit `de99d25` (plus this report). Supabase development project `njrhqkhmeipbuqptesyx` only.

## 1. Implementation summary
The live attendee interface now presents the Supabase-backed schedule and public content as a complete, published-only view:
- Session types and tracks are configured per conference.
- Session schedule status is shown with text and icon labels.
- Venue and speaker pages show published details and safe external links.
- Public content refreshes in the background, survives network failures and is protected against race conditions.

The work extends the Phase 005 data source, mappers, selectors and pages; nothing was rebuilt. There are no database changes.

## 2. Existing functionality reused
- Data access and mapping: `ConferenceDataSource`, `createSupabaseDataSource`, `liveMappers.ts`, `indexContent()` and the schedule selectors (grouping, filtering, conflicts, conference time state).
- Pages: the schedule page (day tabs, URL filters, concurrent grouping), session, speaker, venue, announcement and home pages.
- Utilities: ICS export (`lib/ics.ts`), `Intl` time formatting in the conference time zone.
- Security: the RLS policies from Phase 004, which already hide drafts from the public and time-gate announcements.
- Isolation: the Phase 005 live/prototype isolation and the `personalFeaturesConnected` gate.

## 3. New or modified functionality
**Data source**
- **Published only, for everyone.** Every content query, and the conference lookup, filters `status = 'published'`. Announcements are limited to their publication window. `restrictToPublishedGraph()` drops relationships to unpublished records. This mirrors the public RLS rules, so an administrator at aal2 (whose policies return drafts) sees the same attendee interface as a visitor.
- **Configurable session types.** The name-based mapping to prototype types is removed. `Session.typeId` is the database id, labels come from `ConferenceContent.sessionTypes`, and filter options follow `display_order`. Any type name works without code changes. The prototype keeps its own list in `sessionTypes.ts`.
- **New model fields:**
  - `Session.scheduleStatus` and `featured`
  - `Speaker.websiteUrl`, `linkedinUrl` and `featured`
  - Venue address, coordinates, `mapUrl`, accessibility and parking notes
  - Room description and accessibility notes
- **Featured speakers on Home** now come from database flags (featured speakers, plus speakers of featured sessions that are not canceled) instead of the prototype's "keynote" id.

**Pages**
- **Schedule:**
  - A "Schedule not yet published" state also appears when days exist but no sessions are published.
  - Refresh control with the last update time.
  - Type filter by database id.
  - Correct singular and plural session counts.
- **Session details:**
  - Canceled and rescheduled notices.
  - A prominent "Special instructions" block (the `notice` field) directly under the title, so outdoor activity instructions are easy to find.
  - Room accessibility notes when published.
  - Calendar export withheld for canceled sessions.
  - Clearer not-found text for invalid or unpublished ids.
- **Venues:**
  - Shows published address, accessibility and parking notes.
  - Shows a map link only for a valid http(s) `map_url`.
  - Shows a directions link only when published coordinates or a published street address exist.
  - Lists published rooms with their notes. Nothing is invented for fixtures.
- **Speakers:** shows website and LinkedIn links only when they are valid. Associated sessions include canceled ones with their label.
- **Safe external links:** sponsor and resource links now use `safeHttpUrl` and `ExternalLink`, which accept only http(s) and open with `noopener noreferrer`.
- **Home:**
  - Happening now, Coming up next and next-agenda exclude canceled sessions.
  - The after-conference "My Agenda" link appears only where personal features exist.
- **Live mode:** empty agenda rows in session cards and session details no longer render.

## 4. Live content retrieval and refresh behavior
- **Loading:** all 13 public tables load in parallel. If any request fails, the whole load fails (`LiveDataError`), so a partial snapshot is never presented as complete. If a successful response shows the conference is no longer published, the content is removed and "Conference unavailable" is shown.
- **When it refreshes** (`useContentSnapshot`):
  - On initial load.
  - Every 60 seconds while the tab is visible. Hidden tabs make no requests.
  - When the attendee returns to the tab and the last success is at least 60 seconds old.
  - On the browser `online` event.
  - From the Refresh control on Schedule and Announcements, and from the Retry button.
- **Safeguards:**
  - Only one request runs at a time.
  - A generation counter discards late responses from a previous conference or a previous signed-in user.
  - Background refreshes swap content in place. The selected day, filters (in the URL) and scroll position are preserved, and no full-page spinner is shown.
  - A failed refresh keeps the last valid snapshot and shows: "Unable to refresh conference information. Some details may have changed." The banner includes the last successful update time in the conference time zone and a Retry button. An initial failure shows an error with retry, never empty content.
- **Announcements:** visibility is also evaluated against the clock on every render, so an expired announcement disappears even if refreshing keeps failing.
- **Not included:** no offline storage, no Supabase Realtime, and no fallback to prototype data.
- **Prototype mode:** uses the same provider with manual refresh only.

## 5. Session status handling
| Status | Schedule and cards | Details | Recommendations | Calendar |
|---|---|---|---|---|
| Scheduled | No label | — | Included | Exported |
| Rescheduled | "Rescheduled" badge (calendar-clock icon, text), current time and place | Notice: time and location shown are current | Included | Exported at the current time and location |
| Canceled | Stays listed; "Canceled" badge (X icon, text) on a muted card | Notice: session canceled | Excluded from Happening now, Coming up next, next-agenda and overlap warnings | Not offered |

- **Identifiers:** session identifiers and ICS UIDs (`{sessionId}@{slug}.conferenceapp`) stay stable across changes.
- **No history invented:** previous times and locations are not shown, because the database does not store them.
- **Prepared for Phase 007:**
  - Canceled sessions cannot be newly added to an agenda, but a saved one can still be removed.
  - Overlap detection ignores canceled sessions.
  - Agenda export skips canceled sessions.

## 6. Automated and browser test results
- **`npm run check`:** typecheck pass, lint pass (0 warnings), **15 files, 232 tests pass** (Phase 005: 12 files, 191), build pass.

**New test files**

| File | Tests | Covers |
|---|---|---|
| `src/data/schedule.test.ts` | 13 | Five-day conference in New York time (dynamic day counts, time-zone boundaries); configured type order; concurrent grouping with canceled sessions; combined filters by id; canceled sessions excluded from recommendations and overlaps; featured speakers; the publication graph; announcement windows and expiry without a refresh; safe URLs, address and directions rules; rescheduled ICS times and UIDs |
| `src/state/useContentSnapshot.test.tsx` | 10 | Initial load; 60-second polling without a loading state; hidden-tab suspension; refresh on return only when stale; `online` refresh; no overlapping requests; failure keeps content and marks it stale, then recovers on retry; an initial failure is an error, not empty content; an unavailable conference removes content; conference-switch and user-switch races; no polling in prototype mode |
| `src/app/liveSchedule.test.tsx` | 11 | Canceled and rescheduled labels with axe; drafts hidden from an aal2 administrator; arbitrary type label from the URL, combined filters and clear filters; current-day default and preserved explicit day; canceled detail without a calendar download; rescheduled detail with special instructions and the exported ICS content; unpublished id not found; speaker sessions; venue details and safe links shown only when data exists; Home excludes canceled sessions from Happening now; stale banner, preserved filters and retry |

**Rewritten:** `src/data/liveData.test.ts` (11 tests) covers:
- Type mapping by id.
- `schedule_status` mapping.
- An administrator's draft rows (session, type, venue/room, speaker, links, announcements, sponsors, information, resources, days) excluded.
- A draft conference not opened.
- An unpublished conference reported as unavailable.
- Whole-load failure for any table.

**Test client:** the fake Supabase client now applies `eq`, `lte` and `or` filters like PostgREST, so tests can include draft rows.

**Browser checks:**
- **Setup:** Playwright with Chrome against a local live-mode build. The 30-session fictional schedule was served as synthetic database rows through request interception, with one canceled and one rescheduled session, and the clock fixed at Day 1, 10:45 AM Pacific time.
- **Coverage:** mobile (390 by 844) and desktop (1280 by 900); Home, Schedule, a canceled session, a rescheduled session, a session with special instructions, a venue and a speaker.
- **Results:**
  - axe-core, including color contrast: 0 violations.
  - No horizontal scrolling.
  - Stale banner: content and search kept, retry recovers. Background polling confirmed after 61 seconds of simulated time.
  - Console errors: only the deliberately injected 503 responses.

**Not repeated:** prototype-mode behavior is covered by the existing 33 prototype route tests.

## 7. Database changes, if any
None. No migrations, so the database tests and advisors were not rerun. Read-only queries on the development project confirmed that the demonstration data contains these fixtures, which the attendee interface must hide: an unpublished session ("Unpublished Session Fixture"), a draft announcement, an expired announcement and future-dated announcements.

## 8. Hosted development deployment status
- Commit `de99d25` was pushed to `development`.
- Cloudflare Pages `oes-dev` deployed it as a preview with status success.
- Production branch is `main` with production deployments disabled; previews build only for `development`.
- The Access application "oes-dev - Cloudflare Pages" (`*.oes-dev.pages.dev`, policy "Allow Members") is unchanged.
- I could not load the site from the work environment, because its network does not reach `pages.dev` and the site is behind Access. Visual confirmation on the hosted site is listed under owner actions.

## 9. Deviations and unresolved issues
- **Conference settings not refreshed:** the conference record (name, dates, time zone, branding) is still loaded once per visit. Content, days and the welcome message refresh. A changed time zone or branding appears on the next page load.
- **Scroll position:** content is swapped in place, so scroll is preserved. If a refresh removes sessions above the viewport, the page shifts by their height.
- **Retries on server errors:** supabase-js retries some failed GET requests internally on server errors. A failed refresh may therefore take a few seconds before the stale banner appears.
- **Bottom navigation:** in live mode, My Agenda and Attendees remain in the navigation and lead to "Not available yet", as decided in Phase 005.
- **Bundle size:** the main bundle is about 684 kB minified (Phase 005: 674 kB). The chunk-size warning predates this phase.
- **Screen reader:** no manual screen reader testing.

## 10. Recommendations for Phase 007
- Connect `agenda_entries` behind `AgendaContext`. The status rules are already in place: canceled sessions are never newly added, are excluded from conflicts and export, and remain removable.
- Decide how a saved session that later becomes canceled or unpublished is presented in My Agenda. It currently disappears when unpublished and shows "Canceled" when canceled.
- Personal agenda calendar export can reuse `CalendarExport`, which already skips canceled sessions.
- Consider refreshing the conference record together with content, and decide whether administrator previews belong in the admin area.

## 11. Required owner actions
1. On https://development.oes-dev.pages.dev, review the schedule on your phone and a desktop. Then sign in with your administrator account and complete the authenticator check at `/admin`. Return to the schedule and confirm that "Unpublished Session Fixture" and "Draft Announcement Fixture" do not appear. Before this phase they would have.
2. Optional: to see the Canceled and Rescheduled labels on the hosted site, authorize me to set two demonstration sessions to those statuses temporarily and restore them afterwards. This changes development data only.
3. Still open from Phase 005:
   - Raise the Supabase per-IP sign-in limits for the event.
   - Choose a CAPTCHA approach. Cloudflare Turnstile is recommended because it uses the existing Cloudflare account.

## 12. Confirmation that production infrastructure remains untouched
- **Production Supabase** (`azmszfrkufuforbgnpjn`): not accessed, inspected or modified.
- **Development Supabase:** all queries went to the development project and were read-only.
- **Git:** `main` was not pushed or merged.
- **Cloudflare:** production deployments stay disabled and Cloudflare Access protection is unchanged.
- **No new costs:** no new cloud projects, paid services or plan changes.
- **No secrets** were added to code, configuration or documentation.
