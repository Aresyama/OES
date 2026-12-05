# ConferenceApp: Project Instructions

Durable instructions for Claude Code. Not a changelog; record progress in `docs/DEVELOPMENT_STATUS.md` and decisions in `docs/DECISIONS.md`.

## Objective
**MeetCairn** (meetcairn.app; "Find your way through every event."): mobile-first, reusable conference companion PWA. First deployment: Outdoor Economy Summit 2027 (Arcata, CA, 3 days, up to 250 attendees, America/Los_Angeles). Registration and payment happen externally (DSE); the app never processes payments. Keep platform branding (MeetCairn) separate from conference branding; do not rename repos, projects, database identifiers or `conferenceapp:*` storage keys.

## Roles
- Project owner: final decisions.
- ChatGPT: product strategy, specs, architecture/database/security requirements, UX and copy, acceptance criteria.
- Claude Code: implements approved specs, code, migrations, RLS policies, tests, build and deployment config, technical docs.
- Do not expand scope or invent product requirements. When an unspecified product or architectural decision is needed, raise it to the project owner.
- Do not start a new phase without a new implementation specification.

## Stack
React + TypeScript (strict) + Vite, Tailwind CSS v4 (`@tailwindcss/vite`), React Router (`react-router`), Lucide React, Supabase (Postgres, Auth, Storage, RLS), Cloudflare Pages or compatible static host, Vitest + React Testing Library, oxlint. No Next.js, no paid services, no unnecessary libraries.

## Conventions
- Functional components; separate presentation (`components/`, `pages/`), data access (`lib/`), and config (`config/`).
- No hardcoded conference-specific values in components (enforced by a test). Conference data comes from `useConference()` (`src/conference/`); mock data in `mockConferences.ts` until the database exists. Unknown official values stay null and render as "to be announced"; never invent them or create placeholder links.
- Styling via semantic tokens in `src/styles/tokens.css`, exposed to Tailwind in `src/index.css` (`@theme inline`). Use token classes (`bg-brand`, `text-text-secondary`, `rounded-card`) and typography role utilities (`text-page-title`, `text-body`, `text-meta`...), not raw colors or ad hoc sizes. Brand accent is decorative only.
- Reuse `src/components/ui` components; prefer native elements (`dialog`, `select`). Conference routes live under `/c/:conferenceSlug`; build links with `conferencePath()`.
- Design preview: `/dev/design` on the dev server only.
- Data access: pages use hooks (`useConferenceData`, `useAgenda`, `useOwnProfile`, `useDirectory`, `useDemoAuth`, `useClock`) and pure selectors in `src/data/selectors.ts`; never import mock or prototype data files from components or pages. Replace `prototypeDataSource` and the demo providers when Supabase arrives.
- App mode is build-time only (`VITE_APP_MODE`, `src/config/appMode.ts`): prototype (fictional data, demo sign-in) or live (Supabase Auth and RLS). Never let client input switch modes, never let demo sign-in reach the database, and never fall back to sample data in live mode. Prototype content lives only in `src/prototype/`. Authentication rules: `docs/AUTHENTICATION.md`.
- Use `useAnnounce()` for important dynamic updates; keep announcements brief.
- Accessibility target WCAG 2.2 AA: semantic HTML, keyboard support, visible focus, contrast, reduced motion, 44px touch targets, never color alone.
- Avoid excessive abstraction, oversized components, unnecessary comments, silent failures, speculative features.
- Never claim success without running verification: `npm run check` (typecheck, lint, tests, build).

## Architecture constraints
- Single shared codebase for all conferences. Plan for Platform > Organization > Conference > (days, sessions, speakers, venues, attendees, announcements, resources, sponsors). Scope all conference data to conference/organization. Do not build full multi-tenant SaaS management yet.
- Access levels: public visitor, verified attendee (eligibility stored separately from email verification), conference admin. Platform admin is future; do not implement.
- Admin UI lives under `/admin`, separate from attendee navigation. It must not be presented as secure until authorization exists.

## Security
- Enforce security in the database (RLS) and authorization, never only in the UI.
- Never expose service-role or secret keys to the frontend; only `VITE_SUPABASE_URL` and `VITE_SUPABASE_PUBLISHABLE_KEY` are allowed client-side.
- Never commit secrets; `.env*` is gitignored except `.env.example`.
- No custom password storage or custom auth; use Supabase Auth (passwordless email code planned).
- Directory is opt-in, off by default, revocable; auth emails never public.
- Do not cache private directory data offline; design any personal-data caching for shared devices.
- Institutional (university) review is required for hosting, privacy, accessibility, procurement; technical work alone is not compliance.

## Out of scope
Payments/tickets, direct messaging, chat, social feeds, AI matchmaking, gamification, streaming, native apps, subscription billing, automated org onboarding, full SaaS admin.

## Documentation
Keep current and non-duplicative: `README.md`, `docs/PROJECT_SPEC.md`, `docs/ARCHITECTURE.md`, `docs/DEVELOPMENT_STATUS.md`, `docs/DECISIONS.md`. Update whenever implementation makes them inaccurate.

## Token efficiency
Be concise. Avoid repeated file inspection and long explanations. Prefer implementation and verification over discussion.

## Supabase development requirements
The official Supabase Claude Code plugin (`supabase@claude-plugins-official`) is enabled at project scope in `.claude/settings.json`. It provides the `supabase` and `supabase-postgres-best-practices` skills and the Supabase MCP server.

- Use the official Supabase skills and documentation when implementing Supabase functionality (MCP `search_docs`, or docs pages fetched as `.md`). Check the Supabase changelog for breaking changes; do not rely on memory.
- Use Supabase MCP tools when appropriate and authorized. Keep manual tool approval on; review SQL output before acting on it.
- Prefer official Supabase functionality (Auth, RLS, Storage, CLI) over custom implementations.
- Follow current Supabase and PostgreSQL security best practices, including the plugin skill's security checklist (e.g. never authorize from `user_metadata`).
- Make all schema changes through version-controlled migration files in `supabase/migrations/` (create with `supabase migration new`; never invent filenames).
- Keep generated TypeScript database types (`supabase gen types`) synchronized with the implemented schema; regenerate after every migration.
- Use database-level Row Level Security for authorization; enable RLS on every table in exposed schemas. Never rely solely on frontend authorization.
- After significant database changes, run security and performance advisors (`supabase db advisors` or MCP `get_advisors`) and resolve findings.
- Never expose privileged credentials (service-role/secret keys, DB password, access tokens) in frontend code. Never commit secrets.
- Never connect MCP to production projects or projects containing real attendee information.
- Restrict MCP to the designated development project once it exists: a project-scoped `.mcp.json` server URL with `?project_ref=<dev-ref>` (add `read_only=true` for diagnostic work), limited `features`. Do not use an unscoped, account-wide connection for database work.
- No destructive database operations (drop, truncate, reset, delete data, destructive migrations, pausing/deleting projects) without explicit owner approval.
- No paid services, paid plan upgrades, compute add-ons or new cloud projects without explicit owner approval.
- Supabase projects:
  - Development: `njrhqkhmeipbuqptesyx` (`oes2027-dev`). The only project Claude may connect to via MCP (project-scoped claude.ai connector: docs, database, debugging, development). Not linked to GitHub.
  - Production: `azmszfrkufuforbgnpjn`, linked to GitHub repo `aresyama/OES`; "Deploy to production" is OFF. No MCP connection. Do not modify; it will be provisioned from approved migrations near launch, with owner approval.
- Do not create tables, apply migrations, or implement auth without an approved phase specification. Do not modify an existing Supabase project without approval.
- Database (Phase 004): schema, grants and RLS documented in `docs/DATABASE_SCHEMA.md` and `docs/SECURITY_MODEL.md`. Never edit an applied migration; add a new one, apply it to the development project, keep the local filename equal to the version Supabase recorded, regenerate `src/types/database.generated.ts`, rerun `supabase/tests/` and the advisors.
- Every new table: RLS enabled, Supabase default grants revoked, explicit minimal grants, conference-scoped composite FKs. Helpers go in the `private` schema with `search_path = ''`.
- The development seed is fictional, manual and development-only; never apply it elsewhere or add real people or emails.

## Deployment rules
- Hosted development: Cloudflare Pages project `oes-dev`, branch `development` only (docs/DEPLOYMENT.md). Push to `development` only with owner authorization; never push to or merge into `main` without explicit approval.
- Never enable production deployments on `oes-dev`; production will be a separate project.
- The development site must stay behind Cloudflare Access and must never contain Supabase production configuration or any secret.
