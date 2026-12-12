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

## Approved and implemented (Phase 003: interactive prototype, fictional data)
All content is fictional and labeled "Prototype preview · Sample conference content". Illustrative dates Oct 5 to 7, 2027; official details remain unannounced.
- Home: before (welcome, announcements, agenda invitation, featured speakers, info), during (current day, urgent announcements, next agenda session, happening now, upcoming), after (thanks, evaluation placeholder, resources, schedule and agenda access).
- Schedule: day tabs, search (title, description, speaker, location), track and type filters, clear filters, start-time grouping, concurrent sessions, separate details link and agenda button.
- Session details with notices and ICS export. Speakers, venues (illustrative), announcements (newest first, priority labels), conference information placeholders, sponsor and resource placeholders, Help.
- Simulated account (guest / demo attendee Sam Carter). Guests can browse; saving prompts demo sign-in and completes the save.
- Personal agenda: add/remove, day grouping, conflicts (overlap only; adjacency allowed), persistence per conference and user, ICS export.
- Attendee directory for signed-in attendees: opt-in profiles only, search, interest filter, details.
- Demo profile editing, directory consent default off with immediate withdrawal, separate public email opt-in, preview, reset demo data.
- Rules and mechanics: see docs/ARCHITECTURE.md.

## Approved and implemented (Phase 004: database architecture and security foundation)
Development project only; frontend still uses the prototype. Details: docs/DATABASE_SCHEMA.md, docs/SECURITY_MODEL.md.
- Organizations > conferences > content (days, session types, tracks, venues, rooms, speakers, sessions, session speakers, announcements, resources, sponsors, information), with composite foreign keys preventing cross-conference references and time-zone-aware session/day validation.
- Registrants (external eligibility list), memberships (account ↔ registrant, trusted creation only), conference-scoped admins requiring MFA (aal2), user profiles, attendee profiles, a consent-based directory projection, personal agendas and an administrative audit log.
- RLS on every table with explicit grants; pgTAP authorization tests; idempotent fictional development seed; generated TypeScript types.
- Prototype mode is now opt-in for builds (on for the dev server and the hosted `development` branch only).

## Approved and implemented (Phase 005: MeetCairn identity, authentication, eligibility, administrator MFA)
Details: docs/AUTHENTICATION.md.
- Platform name **MeetCairn** (meetcairn.app, "Find your way through every event."); conference branding stays per conference.
- Build-time prototype/live separation; the hosted development site runs live against the development database, labeled as fictional sample data.
- Supabase email one-time-code sign-in (6 digits, no passwords), session persistence, sign-out, account dialog.
- Secure membership verification RPC matching the confirmed Auth email to the conference's registrants; eligibility ends immediately on revocation or email change; consent withdrawal after revocation.
- `/admin`: sign-in, assignment check, authenticator-app (TOTP) MFA; administrator access requires aal2.
- Live public content (Phase 006) and live personal agenda (Phase 007: `agenda_entries`, cross-device, eligibility-gated additions, owner cleanup after revocation); live attendee profiles and opt-in directory (Phase 008: separate directory and contact-email consent, optional onboarding, owner cleanup after revocation).

## Approved and implemented (Phase 010: conference administration and operations)
Details: docs/ADMINISTRATION.md, STORAGE.md, REGISTRATION_IMPORTS.md, ORGANIZER_GUIDE.md.
- Organizer interface at `/admin` for MFA-verified, owner-assigned conference administrators (no self-service roles, no platform admin).
- Conference settings and branding, additional registration links, publication; program days, types, tracks; schedule editor with time-zone handling, conflicts, cancel/restore and change announcements; speakers, venues and rooms, announcements, resources, sponsors, information; draft preview; activity log.
- Private file storage with signed URLs for conference logo, speaker photos, sponsor logos and PDF resources.
- Registration management and review-first DSE XLSX/CSV imports (no automatic revocation; approval for revocations and reinstatements).

## Approved and implemented (Phase 015A.1: Saved People and private networking notes)
Details: DATABASE_SCHEMA.md (Saved People), SECURITY_MODEL.md, ORGANIZER_GUIDE.md, COMPLETION_REPORT_PHASE_015A_1.md.
- Eligible attendees save other directory listings with a star (cards and profile page) and see them on the Attendees page tab "Saved People"; no new navigation item, no notification to the saved person.
- One private plain-text note per saved person (up to 1,000 characters), synced across the owner's devices, searchable only in the owner's Saved People tab; no administrator access.
- Saved entries and notes are removed permanently when the saved person leaves the directory, deletes their profile or loses eligibility; directory closure hides them; owners can clear them from Your conference data; never copied to the next conference, never stored offline.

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

## Out of scope
Ticketing/payments, direct messaging, live chat, social feeds, AI matchmaking, gamification/leaderboards, live streaming, native apps, subscription billing, automated org onboarding, full SaaS admin.
