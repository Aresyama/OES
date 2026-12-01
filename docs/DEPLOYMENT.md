# Deployment: Hosted Development Environment

Status (2026-12-01): repository configuration complete and verified locally under the Cloudflare Pages runtime. **Not yet deployed**: waiting on owner setup steps (see "Setup status").

## Environments
| Environment | Git branch | Hosting | Data | Access |
|---|---|---|---|---|
| Local development | any | `npm run dev` | Fictional prototype | Local only |
| **Hosted development** | `development` | Cloudflare Pages project `oes-dev` (preview deployment of branch `development`) | Fictional prototype, no Supabase | Cloudflare Access (Pages access policy, email one-time PIN) |
| Production (future) | `main` (TBD) | Separate Cloudflare Pages project, not created | Supabase production `azmszfrkufuforbgnpjn` (future) | Public, after university review |

The hosted development site does not connect to any Supabase project. The production Supabase project is never used by development builds.

## Development site URL
`https://development.oes-dev.pages.dev` (branch alias format `<branch>.<project>.pages.dev`). The exact project subdomain is confirmed when the Pages project is created; update this line if Cloudflare assigns a different subdomain.

The bare `https://oes-dev.pages.dev` (the Pages "production" slot) intentionally has no deployment: production deployments are disabled for this project.

## Git branch strategy
- `development`: hosted development branch. Every push triggers a Cloudflare Pages build of this branch only.
- `main`: the stable line. Not built by the `oes-dev` project. Merging to `main` requires explicit owner approval and does not deploy anything.
- Feature work: short-lived branches merged into `development` after review. Other branches do not deploy (`preview_branch_includes = ["development"]`).
- No GitHub Actions workflows exist in this project. The Supabase GitHub integration on `aresyama/OES` has "Deploy to production" turned off, and the repository has no `supabase/` folder.

## Cloudflare Pages project configuration (`oes-dev`)
- Source: GitHub `aresyama/OES`
- Production branch: `main`, **automatic production deployments: off**
- Preview deployments: **custom, include `development` only**
- Build command: `npm run build`. Output directory: `dist`. Root directory: `/`
- Node.js: 22 (from `.node-version`)
- Environment variables: none required. `CF_PAGES_BRANCH=development` (set by Cloudflare) makes `vite.config.ts` enable `VITE_ENABLE_PROTOTYPE_TOOLS`, which shows the "Preview time" control. Never add Supabase keys, service-role keys or passwords.
- Access policy (Settings > General): **enabled**. Only members of the Cloudflare account can view preview deployments, verified by email one-time PIN. Add other viewers in Zero Trust > Access > Applications.

## Hosting files
- `public/_headers` (copied to `dist/`): security headers (CSP, `X-Frame-Options: DENY`, `nosniff`, `Referrer-Policy`, `Permissions-Policy`, COOP), `X-Robots-Tag: noindex, nofollow`, and immutable caching for `/assets/*`. **Review before any production launch** (remove noindex, add Supabase to `connect-src`).
- `public/robots.txt`: disallow all.
- SPA routing: no `404.html` exists, so Pages serves `index.html` for unknown paths and React Router handles them. No `_redirects` needed.
- `.node-version`: `22`.

## What the hosted development build includes
- Phase 003 prototype with the "Prototype preview · Sample conference content" banner.
- The "Preview time (prototype)" control for previewing before, during and after states.
- Excluded: design system preview (`/dev/design`, local dev server only) and all secrets. Supabase is not configured.

## Deployment workflow
1. Changes are committed and reviewed, then pushed to `development` (Claude pushes only with owner authorization).
2. Cloudflare builds automatically (1 to 2 minutes) and updates the development site.
3. Check build status in Cloudflare: Workers & Pages > `oes-dev` > Deployments.
4. If a build fails, the previous deployment stays live.

## Setup status and owner steps
| Step | Who | Status |
|---|---|---|
| Hosting files, branch `development` committed locally | Claude | Done |
| Connect `aresyama/OES` to Claude with push access | Owner approval | **Pending** |
| Inspect remote branches and workflows, then push `development` | Claude | Pending |
| Install the Cloudflare GitHub app on `aresyama/OES` only | Owner (browser) | **Pending** |
| Create Pages project `oes-dev` with the settings above | Claude via Cloudflare connector, or owner in dashboard | Pending |
| Enable access policy (before the first deployment) | Owner (dashboard) | **Pending** |
| Verify the build, the Access login prompt and routes | Claude + owner on phone | Pending |

## Costs and limits
Cloudflare Pages Free plan: 500 builds per month, 1 build at a time, 20-minute build timeout, 20,000 files per site. Cloudflare Zero Trust Free plan covers up to 50 users. Expected cost: $0. Do not accept any paid plan or payment prompt for this environment.
