# Development Status

**Current phase:** 003, Interactive Attendee Prototype: complete (2026-12-01). Awaiting the Phase 004 specification.

## Task 003A: hosted development environment (2026-12-01): complete
- Live at https://development.oes-dev.pages.dev behind Cloudflare Access (email one-time PIN, account members). Every push to `development` rebuilds it automatically; `main` and other branches never build; production deployments are off.
- Hosting files: `public/_headers` (security headers, noindex), `public/robots.txt`, `.node-version`. Preview-time control enabled only on `development` builds.
- No Supabase connection; production Supabase untouched. Details: docs/DEPLOYMENT.md.

## Completed
- Phase 001 foundation; Task 001A Supabase plugin and rules; Phase 002 design system and shell (baseline commit `299e3e5`).
- Phase 003 (fictional data, local state only):
  - Typed mock data layer and data-source boundary; fictional 3-day sample schedule (30 sessions), 7 tracks, 3 venues/8 rooms, 6 speakers, 4 announcements, 4 resources, 3 placeholder sponsors, 6 information items, 14 attendee profiles (2 not opted in).
  - Home with before/during/after states and a dev-only time simulator.
  - Schedule: day tabs, search, track and type filters, clear filters, concurrent grouping, URL-preserved state.
  - Session details, speakers, venues, announcements, conference information, sponsors, resources, help, functional More menu.
  - Simulated demo account (Sam Carter), guest restrictions, sign-in prompt that completes the pending action.
  - Personal agenda with persistence, day grouping, conflict detection and warnings, ICS export (session and agenda).
  - Attendee directory (verified-attendee gate, opt-in only, search, interest filter, detail views).
  - Editable demo profile, default-off directory consent with immediate withdrawal, separate public email opt-in, preview, reset.
  - Persistent prototype banner; bottom navigation large-text Menu mode.

## Verification (2026-12-01)
- `npm run check`: typecheck pass, lint pass (0 warnings), 144/144 tests pass, build pass.
- Production build contains the prototype banner but not the time simulator or design preview.
- Chrome (Playwright) at 320, 390, 768, 1024, 1440px, guest and demo states, 17 routes: 85 page checks, no horizontal scrolling, bottom nav never covers content, no console errors, axe-core 0 violations (including contrast).
- 150% and 200% browser text size at 320 and 390px across 13 routes: no horizontal scrolling; bottom nav switches to Menu mode with full labels; axe clean with menu open.
- Keyboard: guest add, sign-in dialog, demo sign-in completes the add and announces it; reduced motion honored.
- No manual screen reader testing yet.

## Known limitations
- Sample data is bundled in the production JavaScript while prototype mode is enabled (default). Set `VITE_ENABLE_PROTOTYPE=false` to disable it at build time.
- localStorage persistence is per browser, unencrypted and resettable; it is not production storage.
- With real time (before Sept 2027) only the two pre-conference announcements are published; use the dev time simulator to preview other states.
- Directory filtering and access are simulated in the client; real enforcement requires Supabase RLS.
- Time simulator affects only the current browser and dev builds.
- At 200% text the prototype banner and header take significant height on phones.
- Calendar exports are static snapshots (stated in the UI).

## Required configuration
None for local use. Optional: `VITE_ENABLE_PROTOTYPE=false`.

## Owner decisions needed (for Phase 004 and launch)
- Attendee eligibility source (registration export or integration) and sign-in method details.
- Whether schedule content is public before sign-in (currently yes).
- Official dates, venues, logo, registration URL, contacts, evaluation link.
- Hosting/domain and university privacy, accessibility and security review.

## Recommended next task
Phase 004: Supabase schema, RLS and generated types in the development project for conference content, then a Supabase `ConferenceDataSource`; followed by Supabase Auth with eligibility, agenda and profile tables.
