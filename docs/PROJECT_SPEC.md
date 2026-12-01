# Project Specification

Source: Project Initialization Specification (owner-approved, 2026-12-01).

## Product
Reusable, mobile-first conference companion PWA. Companion to an external registration/payment site; never processes payments. Must work in a standard browser with optional home-screen install. No per-attendee licensing.

First deployment: Outdoor Economy Summit 2027, Arcata, CA; 3 days; up to 250 attendees; America/Los_Angeles. Event specifics must live in data/config, not core components.

## Approved and implemented (Phase 1: initialization)
- App shell with five attendee destinations: Home, Schedule, My Agenda, Attendees, More (superseded by Phase 002 shell).
- Bottom navigation on mobile; adapted (side) navigation on larger screens.
- Placeholder page per destination; separate `/admin` placeholder with no functionality.
- Optional Supabase client; PWA manifest and metadata (no service worker).

## Approved and implemented (Phase 002: design system and shell)
- Typed conference configuration (id, slug, name, short name, year, location, dates, time zone, logo, colors, registration URL, organizer contact, welcome message); local mock for `oes2027`. Unknown official values remain unset.
- Semantic design tokens (brand, neutrals, success/warning/error/info, disabled, focus, hover, selected), overridable per conference.
- Inter typography roles, 4px spacing, radii (card 12px, button 10px, pill badges), minimal shadows.
- Responsive shell: mobile header + bottom navigation (Home/House, Schedule/CalendarDays, My Agenda/Bookmark, Attendees/Users, More/Ellipsis); left navigation at tablet/desktop.
- Routes `/c/:conferenceSlug`, `/schedule`, `/my-agenda`, `/attendees`, `/more`; unknown slug handling.
- Reusable components and a development-only design preview.
- Placeholder pages using spec copy; WCAG 2.2 AA target.

## Approved requirements (not yet specified in detail)
- Access levels: public visitor, verified attendee, conference administrator. Attendee eligibility is separate from email verification. Platform admin deferred.
- Passwordless email-code authentication via Supabase Auth.
- Directory participation: explicit opt-in, off by default, revocable at any time; auth emails never public.
- Security: RLS, org/conference isolation, owner-only agendas, role-based admin, unpublished content protection, auth rate limiting, admin MFA, storage policies, account/data deletion, minimal PII, admin audit logging.
- Accessibility: WCAG 2.2 AA.
- Multi-conference-ready data model; branding configurable through data (name, logo, colors, dates, time zone, venue, registration URL, contact, welcome content).

## Planned features awaiting detailed specifications
- Home: branding, welcome, announcements, upcoming sessions, current day, next agenda session.
- Schedule: day-by-day listings, details, speakers, venues, tracks, search/filter, Add to My Agenda, rescheduled/canceled indicators.
- My Agenda: personal selections, chronological, add/remove, conflict indicators, cross-device sync, optional calendar export.
- Attendee Directory: name, organization, title; optional bio, photo, interests, links.
- Announcements: updates, schedule changes, reminders, urgent notices.
- Conference Information: speakers, venues, maps, parking/transport, accessibility, sponsors, resources, registration link, organizer contact.
- Admin: manage content, schedules, speakers, venues, announcements, resources, attendee eligibility.

## Out of scope
Ticketing/payments, direct messaging, live chat, social feeds, AI matchmaking, gamification/leaderboards, live streaming, native apps, subscription billing, automated org onboarding, full SaaS admin.
