# Decisions

| # | Date | Decision | Reason |
|---|---|---|---|
| 1 | 2026-12-01 | Use the current Vite `react-ts` template defaults: oxlint for linting, TypeScript 7 | Template's current standard; fast, minimal config. Satisfies the linting requirement without adding ESLint. |
| 2 | 2026-12-01 | Tailwind CSS v4 via `@tailwindcss/vite`; tokens as CSS custom properties mapped with `@theme inline` | Centralized tokens; enables runtime per-conference branding overrides. |
| 3 | 2026-12-01 | React Router in data mode (`createBrowserRouter`) with a shared `routes` array | Same route table used in app and tests (`createMemoryRouter`). |
| 4 | 2026-12-01 | Desktop uses a left sidebar; mobile uses a fixed bottom bar | Spec requires bottom nav on mobile and adapted nav on larger screens. |
| 5 | 2026-12-01 | Env var `VITE_SUPABASE_PUBLISHABLE_KEY` (accepts publishable or legacy anon key) | Current Supabase key naming; both are public-safe. |
| 6 | 2026-12-01 | Manifest uses neutral "ConferenceApp" identity and placeholder icons | Avoid embedding event branding; per-conference manifest is a future decision. |
| 7 | 2026-12-01 | Official Supabase Claude Code plugin enabled at project scope | Requested by owner; MCP connection deferred until a dev project is approved. |
| 8 | 2026-12-01 | Task 001A: Supabase development requirements adopted (official skills/docs first, migrations in version control, RLS-based authorization, advisors after DB changes, MCP limited to a project-scoped dev connection, approval required for destructive operations and paid services) | Owner requirement; recorded in CLAUDE.md. |
| 9 | 2026-12-01 | Plugin's bundled MCP server is account-wide; database work must use a project-scoped server (`project_ref`) once the dev project is designated | Plugin MCP URL has no project scoping; Supabase recommends project scoping and dev-only connections. |
| 10 | 2026-12-01 | Separate Supabase projects: `njrhqkhmeipbuqptesyx` (development, MCP-connected) and `azmszfrkufuforbgnpjn` (production, no MCP) | Keeps Claude's tooling away from the database that will hold real attendee data. |
| 11 | 2026-12-01 | Conference-scoped routes `/c/:conferenceSlug/...`; `/` redirects to `appConfig.demoConferenceSlug`; Phase 1 paths redirect | Spec routing; preserves earlier URLs. `/agenda` became `my-agenda`. |
| 12 | 2026-12-01 | Branding applied as inline `--brand-*` CSS variables on the conference layout; other tokens derived or fixed | Per-conference theming through data, no component changes. |
| 13 | 2026-12-01 | Brand accent restricted to decorative/background use with dark text; added `--color-border-strong` for form controls | Accent is 2.3:1 on white; spec border color is 1.3:1, below the 3:1 non-text contrast minimum for controls. |
| 14 | 2026-12-01 | Inter via `@fontsource-variable/inter` (bundled, self-hosted) | No external font requests. |
| 15 | 2026-12-01 | Native `<dialog>`, `<select>`, `type=search`; custom Tabs per WAI-ARIA | Native behavior where available; no component library dependency. |
| 16 | 2026-12-01 | Design preview mounted by `main.tsx` as a separate app under `import.meta.env.DEV`, not a router route | Nested routers are not allowed; static DEV check guarantees removal from production. |
| 17 | 2026-12-01 | axe-core in Vitest (jsdom) plus manual real-browser axe runs; no Storybook or Playwright dependency | Spec: automated a11y testing where practical without substantial dependencies. |
| 18 | 2026-12-01 | Spec page copy centralized in `src/content/pageCopy.ts` | Keeps event wording out of reusable components; moving it into per-conference data is an owner decision. |
| 19 | 2026-12-01 | Account placeholder opens a dialog stating sign-in is unavailable; More entries are non-interactive with "Coming soon" | Spec: no dead-end interactions that appear functional. |
| 20 | 2026-12-01 | Separate `tsconfig.test.json` (Node types for tests only) | Keeps Node globals out of application code. |
| 21 | 2026-12-01 | Baseline commit on local branch `main` (repository had no commits; no remote configured) | Phase 003 version-control baseline; matches GitHub default branch naming. Not pushed. |
| 22 | 2026-12-01 | Public content loaded as one bundle per conference through `ConferenceDataSource`; pages use hooks and pure selectors | Simple boundary that a Supabase implementation can replace; ~250 attendees and ~30 sessions fit easily in one request. |
| 23 | 2026-12-01 | Directory data separate from public content; data source returns `requires-verified-attendee` for guests and only opted-in profiles | Mirrors the planned RLS model; non-participants never reach the UI. |
| 24 | 2026-12-01 | Prototype data and demo auth isolated in `src/prototype/`, gated by `VITE_ENABLE_PROTOTYPE`; time simulator additionally gated by `import.meta.env.DEV` | Spec: prototype must be excludable from production. |
| 25 | 2026-12-01 | localStorage via a `useSyncExternalStore` store; keys namespaced `conferenceapp:prototype:v1:{type}:{conferenceId}:{userId}` | Synchronized controls across pages, per-user and per-conference isolation, no new dependency. |
| 26 | 2026-12-01 | Schedule filters and selected day kept in URL query parameters | Preserved on back navigation and shareable. |
| 27 | 2026-12-01 | ICS times written in UTC (`Z`) instead of TZID with VTIMEZONE | Unambiguous and universally supported; calendar apps convert to local time. |
| 28 | 2026-12-01 | Conflict = strict interval overlap; adjacency is not a conflict | Spec rule. |
| 29 | 2026-12-01 | Bottom navigation switches to a Menu button + dialog below 19em viewport width (em media query tracks the user's text size) | Fixes label truncation at 200% text without shrinking text or touch targets. |
| 30 | 2026-12-01 | Global `overflow-wrap: anywhere`, wrapping badges and tabs | Eliminates horizontal scrolling at enlarged text. |
| 31 | 2026-12-01 | Two pre-conference announcements dated Nov 2026 | So the real-time view shows published announcements; urgent sample is timed to Day 2 (07:30 to 18:00). |
| 32 | 2026-12-01 | Directory consent and public-email opt-in apply immediately; other profile fields apply on Save | Spec: withdrawal must be immediate. |
| 33 | 2026-12-01 | Signed-in account button uses a user-check icon rather than initials | Keeps the accessible name consistent with visible content (WCAG 2.5.3). |
| 34 | 2026-12-01 | Hosted development on Cloudflare Pages project `oes-dev`: only branch `development` deploys (as a preview deployment); production deployments disabled; future production uses a separate project | Keeps dev and production fully separate and lets the built-in Pages access policy protect the dev site. |
| 35 | 2026-12-01 | Cloudflare Access (Pages access policy, email one-time PIN, account members) restricts the dev site | Spec: unlisted URLs are not private. |
| 36 | 2026-12-01 | Security headers and noindex via `public/_headers`; robots.txt disallow; SPA fallback relies on Pages default (no 404.html) | Native Pages features, verified locally with `wrangler pages dev`. |
| 37 | 2026-12-01 | Preview-time control enabled on hosted builds of `development` via `CF_PAGES_BRANCH` (`VITE_ENABLE_PROTOTYPE_TOOLS`); design preview stays local-only | Owner needs to review all Home states on a phone; no other branch gets the tool. |
| 38 | 2026-12-01 | Composite foreign keys `(conference_id, x_id) → (conference_id, id)` for every intra-conference reference, plus an immutable `conference_id` trigger | Spec: cross-conference relationships prevented by constraints, not frontend checks. |
| 39 | 2026-12-01 | `text` + `check` constraints instead of Postgres enums for statuses and kinds | New values need only a migration; no enum rewrites. |
| 40 | 2026-12-01 | Helpers in an unexposed `private` schema; security definer only where a policy must read a protected table; `search_path = ''`; helpers take no user id except `is_listed_attendee_eligible`, which answers only for eligible callers of the same conference | Supabase guidance; prevents privilege enumeration and recursive RLS. |
| 41 | 2026-12-01 | Admin = `conference_admins` row AND JWT `aal = aal2`, checked inside `is_conference_admin()` | Spec: admin access requires MFA; aal1 admins get public access only. |
| 42 | 2026-12-01 | Directory as a trigger-maintained projection table (`attendee_directory`), with read access also requiring viewer and listed-attendee eligibility | Auditable column-level privacy without view security pitfalls; stale rows of revoked attendees stay hidden. |
| 43 | 2026-12-01 | Explicit grants per table and column (revoking Supabase default grants); client column grants exclude ownership, consent, slug, organization and storage-path columns | RLS is not a substitute for privileges (spec 28). |
| 44 | 2026-12-01 | Session/day agreement and publication dependencies validated by triggers using the conference's own time zone | Spec: no hardcoded America/Los_Angeles; publishing cannot expose drafts. |
| 45 | 2026-12-01 | Owners may always read and delete their own profile and agenda, but create/update requires current eligibility | Spec: cleanup after revocation without continued participation. |
| 46 | 2026-12-01 | Development seed generated from the prototype sample data (`devSeed.ts`) with deterministic UUID v5 ids computed in SQL, upserts, seeding disabled in `supabase/config.jsonc`; applied manually to the development project | Single source of fictional content, idempotent, never automatic. |
| 47 | 2026-12-01 | Database tests as pgTAP files run in a rolled-back transaction on the remote development project (no Docker available); `scripts/bundle-db-tests.mjs` inlines fixtures and returns all TAP lines as one result set for the SQL editor / MCP | Owner's managed PC cannot run a local stack; same files run with `supabase test db` later. |
| 48 | 2026-12-01 | Prototype mode opt-in: on for the dev server, tests and `development` branch builds; flags default to `'false'` constants and `sideEffects` lets builds drop sample data | Spec 34: production must fail safe and contain no fictional content by default. |
| 49 | 2026-12-01 | Generated types kept in `src/types/database.generated.ts`, separate from `src/data/types.ts`; a test fails if migrations and generated tables diverge | Spec 33: explicit mapping boundary; keeps types current. |
| 50 | 2026-12-04 | Platform name MeetCairn (meetcairn.app) in config, metadata, auth UI and emails; conference branding unchanged; repos, projects, database identifiers and storage keys keep their names | Spec 4: permanent identity without breaking existing identifiers. |
| 51 | 2026-12-04 | Single build-time `VITE_APP_MODE` (prototype or live); default prototype on the dev server, live in every build; live without configuration shows a configuration error | Spec 8 and 34: explicit separation, fail-safe builds, no client-controlled switch. |
| 52 | 2026-12-04 | Eligibility bound to the current confirmed `auth.users` email (`private.user_is_eligible`), not JWT claims | Spec 17: revocation and email changes take effect immediately; pending changes never count. |
| 53 | 2026-12-04 | Membership verification as a PostgreSQL RPC (private `SECURITY DEFINER` body behind a public `SECURITY INVOKER` wrapper) with an advisory lock, a registrant row lock and `on conflict do nothing`; four coarse results | Spec 16: transactional, idempotent, concurrency-safe, no enumeration; the wrapper keeps the security advisor clean. |
| 54 | 2026-12-04 | Separate `withdraw_directory_consent` RPC for revoked attendees | Spec 17: consent withdrawal without restoring general editing. |
| 55 | 2026-12-04 | Live mode shows "Not available yet" for agenda, directory and profile and hides agenda controls | Spec 8 and 24: no simulated private data with real accounts; these features land in Phases 007 and 008. |
| 56 | 2026-12-04 | Sign-in UI built as a reusable flow hook (dialog on conference pages, inline on `/admin`); verification result shown in the same dialog | One implementation of the OTP state machine; admin sign-in has no conference context. |
| 57 | 2026-12-04 | Interrupted MFA setup recovered by removing only unverified TOTP factors before enrolling again | Spec 21: recovery without ever removing verified factors. |
| 58 | 2026-12-04 | One HTML template for both Magic link and Confirm signup; version-controlled in `supabase/templates/` | OTP sign-in uses Magic link for returning users and Confirm signup for new users. |
| 59 | 2026-12-04 | Dashboard Auth settings applied by the owner (MCP cannot change Auth config) | Owner choice; documented in AUTHENTICATION.md. |
| 60 | 2026-12-05 | Attendee interface requests published rows explicitly and restricts relationships client-side, in addition to RLS | Spec 4: administrators' policies return drafts; previews come later. |
| 61 | 2026-12-05 | Session types use database ids and configured labels; the prototype keeps its own type list in `sessionTypes.ts` | Spec 5: any type name without code changes; prototype preserved. |
| 62 | 2026-12-05 | Any failed table request fails the whole content load; refreshes keep the previous snapshot | Spec 14: no partial snapshot presented as complete. |
| 63 | 2026-12-05 | Public content refresh by polling (60 s, visible tabs only), visibility return, `online` and a manual control; no Realtime or offline storage | Spec 11. |
| 64 | 2026-12-05 | Canceled sessions stay listed, are never recommended, exported or counted as overlaps; saved canceled sessions can still be removed (prototype) | Spec 7 and 13; prepares Phase 007. |
| 65 | 2026-12-05 | Featured speakers derived from `speakers.featured` plus speakers of featured, non-canceled sessions | Replaces the prototype "keynote" name check so any conference's labels work. |
| 66 | 2026-12-05 | Directions links built only from published coordinates or street address; map links only from a validated `map_url` | Spec 9: no invented locations. |
| 67 | 2026-12-05 | Canceled-session rule enforced in the agenda insert policy with `alter policy` (no drop), keeping existing entries | Spec 7: database enforcement, not only disabled controls. |
| 68 | 2026-12-05 | Live agenda as a hook behind the existing `AgendaContext`; optimistic per-entry writes with server reconciliation; no new state library | Spec 4 and 6. |
| 69 | 2026-12-05 | Agenda refresh piggybacks on the public-content refresh (plus visibility, reconnect, manual), no separate timer | Spec 11: avoid unnecessary polling. |
| 70 | 2026-12-05 | Signed-in users without eligibility get a "restricted" agenda (review and remove only) | Spec 5: owner cleanup without new entries. |
| 71 | 2026-12-05 | Pending pre-sign-in save held in memory and completed only after verification, re-checking availability | Spec 5. |
| 72 | 2026-12-05 | Feature gates split: `agendaConnected` (both modes), `directoryAndProfileConnected` (prototype until Phase 008) | Spec 14. |
| 73 | 2026-12-05 | Email sharing forced off by the consent trigger whenever directory participation is off or the contact email is empty | Phase 008 spec 10: rejoining must not restore email sharing; enforced in the database, not only the UI. |
| 74 | 2026-12-05 | Profile edits wait for the server (no optimistic state) and send only fields changed since the form was opened; consent is never part of a save | Spec 8: success only after confirmation; stale forms cannot overwrite other fields or restore consent. |
| 75 | 2026-12-05 | Directory withdrawal always uses `withdraw_directory_consent` (also clears email sharing); publishing and email sharing use ordinary owner updates | One withdrawal path that also works after revocation. |
| 76 | 2026-12-05 | Directory loads call `verify_conference_membership` alongside the projection query | RLS returns no rows (not an error) to revoked viewers; an empty result must never hide a revocation. |
| 77 | 2026-12-05 | Directory results kept in memory only; after a failed refresh they stay visible (marked stale) for at most 5 minutes | Spec 16: private data must not remain available indefinitely; brief network loss stays usable. |
| 78 | 2026-12-05 | Onboarding invitation lives in the existing post-verification dialog and is shown only after sign-in; "Not now" is not stored | Spec 5: no new screens, no repeated interruptions, no personal data in browser storage. |
| 79 | 2026-12-05 | Interest suggestions keyed by conference slug in `src/content/profileInterests.ts`; up to 10 interests of 40 characters, case-insensitively unique | Spec 7: no event values in reusable components; within the database limit of 20. |
| 80 | 2026-12-05 | Names required for any saved profile (database rule), not only for publishing | Existing `attendee_profiles` constraint; avoids a schema change. |
| 81 | 2026-12-05 | Feature gates `directoryConnected` and `profilesConnected`, both on in both modes | Spec 17. |
