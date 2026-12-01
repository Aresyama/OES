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
