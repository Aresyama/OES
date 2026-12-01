# ConferenceApp

Mobile-first Progressive Web App that serves as a conference companion (schedule, personal agenda, opt-in attendee directory, announcements, conference info). Built to be reused across conferences. First deployment: Outdoor Economy Summit 2027. "ConferenceApp" is a temporary internal name.

Current phase: **002 complete** (design system and app shell with placeholder pages). See `docs/DEVELOPMENT_STATUS.md`.

## Technology
React, TypeScript, Vite, Tailwind CSS v4, Inter (self-hosted), React Router, Lucide React, Supabase (planned backend), Vitest + React Testing Library + axe-core, oxlint. Static hosting on Cloudflare Pages or similar.

## Local development
Requires Node.js 20.19+ (22 LTS recommended).

```bash
npm install
npm run dev        # http://localhost:5173
```

- App: http://localhost:5173 (redirects to the demo conference `/c/oes2027`)
- Design system preview (dev server only): http://localhost:5173/dev/design

The app runs without any Supabase credentials.

## Environment variables
Copy `.env.example` to `.env.local` (gitignored) only when connecting a Supabase project:

| Variable | Purpose |
|---|---|
| `VITE_SUPABASE_URL` | Supabase project URL |
| `VITE_SUPABASE_PUBLISHABLE_KEY` | Supabase publishable (or legacy anon) key |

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
Deploy `dist/` to a static host. Single-page routing requires a fallback to `index.html` (configured at deployment time; not yet set up).

## Supabase tooling (Claude Code)
The official Supabase plugin is enabled for this project. On a new machine:

```bash
claude plugin marketplace add anthropics/claude-plugins-official
claude plugin install supabase@claude-plugins-official --scope project
```

Then start `claude` and run `/reload-plugins`. To connect MCP to the **development** project only, copy the command from Supabase Dashboard > Connect > MCP (client: Claude Code). Check that its URL contains `project_ref=<dev-ref>`, then run `/mcp`, choose `supabase`, and pick **Authenticate**. Never connect MCP to production or to a project with real attendee data. Full rules: `CLAUDE.md`.

## Documentation
- `CLAUDE.md`: persistent development instructions
- `docs/PROJECT_SPEC.md`: approved and planned requirements
- `docs/ARCHITECTURE.md`: technical architecture
- `docs/DEVELOPMENT_STATUS.md`: progress and next steps
- `docs/DECISIONS.md`: decision log
