# Architecture

## Overview
Static single-page React app (Vite build) served from a static host. Backend will be Supabase (Postgres, Auth, Storage) with authorization enforced by Row Level Security. No custom server. The app does not yet call Supabase.

## Source layout
```
src/
  app/routes.tsx               Route table (shared by browser router and tests)
  conference/
    types.ts                   ConferenceConfig, ConferenceBranding, OrganizerContact
    mockConferences.ts         Local mock data (Outdoor Economy Summit 2027)
    conferenceRepository.ts    getConferenceBySlug (future: Supabase query)
    context.ts                 ConferenceContext + useConference()
    theme.ts                   brandingToCssVariables (branding -> --brand-* tokens)
    format.ts                  formatConferenceDates ("Dates to be announced" when null)
    paths.ts                   conferencePath(slug, section)
  config/appConfig.ts          Platform config: productName, demoConferenceSlug, Supabase env
  config/navigation.ts         Attendee nav items (label, section, Lucide icon)
  content/pageCopy.ts          Temporary page copy (from Phase 002 spec)
  components/ui/               Design-system components (see below)
  components/layout/           AppShell, ConferenceLayout, ConferenceHeader,
                               BottomNavigation, DesktopNavigation, ConferenceMark
  pages/attendee/              Home, Schedule, MyAgenda, Attendees, More, NotFound
  pages/StandaloneNotFoundPage Unknown conference / unknown top-level path
  pages/admin/                 Admin placeholder (no functionality, no auth)
  pages/dev/                   Design system preview (development only)
  hooks/useDocumentTitle.ts
  lib/                         cn, initials, supabase (optional client)
  styles/tokens.css            Design tokens
  index.css                    Font, Tailwind, token-to-theme mapping, typography roles
  test/                        Vitest setup, renderRoute + axe helper
```

## Routing
| Path | Renders |
|---|---|
| `/` | Redirect to `/c/{demoConferenceSlug}` (`oes2027`) |
| `/schedule`, `/agenda`, `/attendees`, `/more` | Phase 1 paths, redirected to the demo conference |
| `/c/:conferenceSlug` | `ConferenceLayout` -> `AppShell` -> Home |
| `/c/:conferenceSlug/schedule`, `/my-agenda`, `/attendees`, `/more` | Attendee pages |
| `/c/:conferenceSlug/*` | In-conference "Page not found" |
| `/c/<unknown>` | Standalone "Conference not found" (no shell) |
| `/admin/*` | Admin placeholder (neutral styling, not linked, no auth) |
| `*` | Standalone "Page not found" |

Future detail routes (e.g. `/c/:slug/sessions/:id`) are added as children of `/c/:conferenceSlug`.

`/dev/design` is not a route: `main.tsx` mounts the preview as a separate app only when `import.meta.env.DEV`, so it is removed from production builds (verified: no preview code in `dist/`).

## Branding and theming
- `ConferenceLayout` resolves the slug, provides `ConferenceContext`, and sets `--brand-primary/secondary/accent/subtle/background` as inline CSS variables from `conference.branding`.
- All other tokens are semantic and derive from these (`color-mix`) or are fixed neutrals/status colors, so a new conference changes colors through data only.
- Missing logo renders a monogram (`ConferenceMark`). Missing dates, registration URL, contact render as "to be announced" text, never as links.
- Brand accent is decorative/background only (2.3:1 on white); text on accent uses `--color-on-accent`.

## Design system
- Tokens: `src/styles/tokens.css` (brand, neutrals, interaction states, status fg/bg/border, radii, shadows, layout). Mapped to Tailwind utilities via `@theme inline` (`bg-brand`, `text-text-secondary`, `rounded-card`, ...).
- Typography: Inter Variable, self-hosted via `@fontsource-variable/inter`, system fallbacks. Roles as utilities: `text-page-title`, `text-section-heading`, `text-card-heading`, `text-body`, `text-secondary`, `text-label`, `text-meta`, `text-small` (rem-based).
- Spacing: Tailwind 4px scale. Page padding 16/24/32px at mobile/md/lg. Radii: card 12px, button/input 10px, badge pill.
- Components (`components/ui`): Button, ButtonLink, IconButton, Card, Badge, TextInput, SearchInput, Select (native), Tabs (WAI-ARIA, roving tabindex), PageHeader, SectionHeader, Avatar, EmptyState, LoadingState, ErrorState, Skeleton, Alert, Dialog (native `<dialog>`).

## Responsive shell
- < 768px: compact sticky `ConferenceHeader` (mark, short name, Account button) and fixed `BottomNavigation`; safe-area insets applied; main content padded by nav height + inset so nothing is hidden.
- >= 768px: sticky 256px `DesktopNavigation` (branding, nav, Account), content centered at max 48rem.
- Active nav: `aria-current="page"`, bold label, heavier icon, plus pill (mobile) or side bar indicator (desktop).
- Skip link; focus moves to `<main>` on route change. Account opens an honest "sign-in not available" dialog.

## Testing and quality
Vitest (jsdom) + Testing Library + axe-core (contrast and landmark uniqueness excluded in jsdom). Real-browser verification with axe including contrast is run manually (see DEVELOPMENT_STATUS). Strict TypeScript; separate `tsconfig.test.json` adds Node types for tests only. oxlint.

## Development tooling
- Supabase Claude Code plugin enabled at project scope; rules in `CLAUDE.md`.
- Supabase projects: development `njrhqkhmeipbuqptesyx` (MCP via project-scoped claude.ai connector); production `azmszfrkufuforbgnpjn` (GitHub-linked to `aresyama/OES`, auto-deploy off, no MCP). Both empty.

## Boundaries
No database schema, migrations, auth, service worker, or deployment configuration exist yet.
