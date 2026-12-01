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
