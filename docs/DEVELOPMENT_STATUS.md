# Development Status

**Current phase:** 002, Design System and Application Shell: complete (2026-12-01). Awaiting next implementation specification.

## Completed
- Phase 001: project foundation (Vite, React 19, strict TS, Tailwind 4, React Router, Lucide, Supabase client, Vitest, oxlint, PWA manifest, docs).
- Task 001A: Supabase plugin (project scope) and Supabase development rules in `CLAUDE.md`. Dev project `njrhqkhmeipbuqptesyx` connected via project-scoped connector; production project `azmszfrkufuforbgnpjn` untouched, GitHub auto-deploy off.
- Phase 002:
  - Typed conference configuration with local mock data for `oes2027`; unknown official values are null and shown as "to be announced".
  - Semantic design tokens with checked contrast; runtime per-conference brand overrides.
  - Inter (self-hosted) and typography roles; 4px spacing; radii and surfaces per spec.
  - 18 reusable UI components plus shell components (AppShell, ConferenceHeader, BottomNavigation, DesktopNavigation).
  - Conference routes `/c/:conferenceSlug/...`, root redirect to demo, Phase 1 path redirects, unknown-slug and unknown-page states.
  - Placeholder pages with spec copy; More entries marked "Coming soon" and non-interactive; Account opens a "sign-in not available" dialog.
  - Development-only design preview at `/dev/design` (dev server only).

## Verification (2026-12-01)
- `npm run typecheck`, `npm run lint`: pass (0 warnings)
- `npm test`: 69/69 pass (routing, navigation, placeholders, branding, components, axe-core in jsdom)
- `npm run build`: pass; preview code absent from `dist/`; `/dev/design` in production shows "Page not found"
- Chrome (Playwright) at 320, 390, 768, 1024, 1440px across 7 pages (35 checks): no horizontal scroll, bottom navigation never covers content, no console errors, axe-core (including color contrast) 0 violations
- Keyboard: logical tab order (skip link, header, content, nav); dialog traps focus, closes on Escape, returns focus
- 200% browser text size: no horizontal scroll; layout reflows
- Reduced motion honored
- Automated checks do not establish full WCAG 2.2 AA conformance; manual screen reader testing has not been performed.

## Known limitations
- At 200% text size on narrow phones, longer bottom-nav labels truncate with an ellipsis (accessible names remain complete).
- Page copy for the demo uses "summit" wording and lives in `src/content/pageCopy.ts`, not per-conference data.
- Monogram placeholder until an official logo exists; PWA manifest still uses neutral ConferenceApp identity.
- Root route always redirects to the demo conference (development behavior).
- No manual screen reader (VoiceOver/NVDA) pass yet.

## Required configuration
None to run locally.

## Owner decisions needed
- Official dates, logo, registration URL, organizer contact, welcome message.
- Whether page copy (e.g. "summit") becomes per-conference content data.
- Production root behavior (conference picker vs. single-conference redirect) and per-conference PWA manifest.
- Production domain/host and university review path; attendee eligibility source; public visibility of schedule.

## Recommended next task
Phase 003 specification: conference data model and RLS (organizations, conferences, days, sessions, speakers, venues, announcements) in the development Supabase project, replacing mock configuration.
