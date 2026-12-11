# MeetCairn

*Find your way through every event.* MeetCairn is a mobile-first conference and event companion (schedule, personal agenda, opt-in attendee directory, announcements, conference info), built to be reused across conferences. First deployment: Outdoor Economy Summit 2027. Repository, Supabase and Cloudflare project names keep their original identifiers.

Current phase: **015A** complete: release candidate for Outdoor Economy Summit 2027 prepared on `development`; production not yet activated (feature freeze). Builds run in **live mode** (Supabase); `npm run dev` runs the **prototype** (fictional content, simulated sign-in). See `docs/DEVELOPMENT_STATUS.md` and `docs/AUTHENTICATION.md`.

> The prototype is not authorized for public launch. Sample dates, sessions, speakers, venues and attendees are fictional.

## Technology
React, TypeScript, Vite, Tailwind CSS v4, Inter (self-hosted), React Router, Lucide React, Supabase (Postgres, Auth, Storage, RLS), Vitest + React Testing Library + axe-core, oxlint. Static hosting on Cloudflare Pages or similar.

## Local development
Requires Node.js 20.19+ (22 LTS recommended).

```bash
npm install
npm run dev        # http://localhost:5173
```

- App: http://localhost:5173 (redirects to the demo conference `/c/oes2027`)
- Design system preview (dev server only): http://localhost:5173/dev/design
- Demo sign-in: Account button, then "Demo sign-in" (fictional attendee Sam Carter; no personal data requested)
- Preview time (dev server only): select in the yellow prototype banner to view before / during / after states
- Reset demo data: My Profile, then "Reset demo data" (agenda and profile live in this browser's localStorage)

The app runs without any Supabase credentials.

## Environment variables
Copy `.env.example` to `.env.local` (gitignored) only when connecting a Supabase project:

| Variable | Purpose |
|---|---|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable (or legacy anon) key |
| `VITE_APP_MODE` | `prototype` or `live`. Default: prototype for `npm run dev`, live for every build. Live mode requires the two Supabase values and never falls back to sample data |
| `VITE_SAMPLE_DATA_NOTICE` | `true` labels a live build as reading fictional development data (set automatically for Cloudflare `development` builds) |

Only public client values belong here. Never put a service-role or secret key in any `VITE_` variable; those are bundled into the browser.

## Commands
| Command | Description |
|---|---|
| `npm run dev` | Development server |
| `npm run typecheck` | TypeScript validation |
| `npm run lint` | Lint with oxlint |
| `npm test` | Run tests once |
| `npm run test:watch` | Tests in watch mode |
| `npm run build` | Typecheck and production build to `dist/` |
| `npm run preview` | Serve the production build locally |
| `npm run check` | Typecheck, lint, test and build |

## Production build
```bash
npm run build
npm run preview    # http://localhost:4173
```
A plain build is a live build: it needs the Supabase values and contains no sample data or demo sign-in. To build the prototype instead: `VITE_APP_MODE=prototype npm run build`. To run live mode locally, put the development project's public URL and publishable key in `.env.local` and start `VITE_APP_MODE=live npm run dev`. Deploy `dist/` to a static host. Single-page routing requires a fallback to `index.html` (configured at deployment time; not yet set up).

## Supabase tooling (Claude Code)
The official Supabase plugin is enabled for this project. On a new machine:

```bash
claude plugin marketplace add anthropics/claude-plugins-official
claude plugin install supabase@claude-plugins-official --scope project
```

Then start `claude` and run `/reload-plugins`. To connect MCP to the **development** project only, copy the command from Supabase Dashboard > Connect > MCP (client: Claude Code). Check that its URL contains `project_ref=<dev-ref>`, then run `/mcp`, choose `supabase`, and pick **Authenticate**. Never connect MCP to production or to a project with real attendee data. Full rules: `CLAUDE.md`.

## Database (development project only)
- Migrations: `supabase/migrations/` (never edit an applied one; add a new file).
- Development seed (fictional, manual, development project only): `supabase/seeds/development.sql`.
- Authorization tests (pgTAP): `supabase/tests/`. Without Docker, run `node scripts/bundle-db-tests.mjs supabase/tests/<file>.sql` and paste the output into the development project's SQL editor; it always rolls back.
- Generated types: `src/types/database.generated.ts`.
- Details: `docs/DATABASE_SCHEMA.md`, `docs/SECURITY_MODEL.md`.

## Hosted development site
Branch `development` deploys automatically to Cloudflare Pages (access-restricted). Setup, URL and workflow: `docs/DEPLOYMENT.md`.

## Documentation
- `CLAUDE.md`: persistent development instructions
- `docs/PROJECT_SPEC.md`: approved and planned requirements
- `docs/ARCHITECTURE.md`: technical architecture
- `docs/DEVELOPMENT_STATUS.md`: progress and next steps
- `docs/DECISIONS.md`: decision log
- `docs/DEPLOYMENT.md`: environments, branches, hosting
- `docs/DATABASE_SCHEMA.md`: tables, relationships, migrations, seed
- `docs/SECURITY_MODEL.md`: roles, RLS, helper functions, database tests
- `docs/AUTHENTICATION.md`: MeetCairn identity, sign-in, membership verification, administrator MFA, email limits
- `docs/ADMINISTRATION.md`: organizer interface, access and behavior
- `docs/STORAGE.md`: private file storage and signed URLs
- `docs/REGISTRATION_IMPORTS.md`: registration management and DSE spreadsheet imports
- `docs/ORGANIZER_GUIDE.md`: plain-language guide for conference organizers
- `docs/RELEASE_CANDIDATE.md`: release candidate inventory, environment variables, build guard
- `docs/PRODUCTION_ACTIVATION_RUNBOOK.md`: ordered production activation and private preparation (Phase 015B)
- `docs/PUBLIC_LAUNCH_CHECKLIST.md`: public launch (Phase 015C)
- `docs/SEASONAL_MAINTENANCE.md`: quiet-period, demonstration and pre-activation checklists
- `docs/OWNER_DECISIONS.md`: owner decisions
- `docs/PRIVACY_NOTICE_DRAFT.md`: attendee privacy notice draft (not yet approved)
- `docs/PRODUCTION_READINESS.md`: readiness classification and outstanding acceptance tests
