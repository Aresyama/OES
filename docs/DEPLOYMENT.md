# Deployment: Hosted Development Environment

Status (2026-12-01): **live and access-restricted** at https://development.oes-dev.pages.dev (first build `85ae8df5`, commit `6ba3e55`).

## Environments
| Environment | Git branch | Hosting | Data | Access |
|---|---|---|---|---|
| Local development | any | `npm run dev` | Fictional prototype | Local only |
| **Hosted development** | `development` | Cloudflare Pages project `oes-dev` (preview deployment of branch `development`) | Fictional prototype, no Supabase | Cloudflare Access (Pages access policy, email one-time PIN) |
| Production (future) | `main` (TBD) | Separate Cloudflare Pages project, not created | Supabase production `azmszfrkufuforbgnpjn` (future) | Public, after university review |

The hosted development site does not connect to any Supabase project. The production Supabase project is never used by development builds.

## Development site URL
**https://development.oes-dev.pages.dev** (always the latest `development` build). Each build also gets a permanent hash URL such as `https://85ae8df5.oes-dev.pages.dev`; these are covered by the same Access policy.

The bare `https://oes-dev.pages.dev` (the Pages "production" slot) intentionally has no deployment: production deployments are disabled for this project.

## Git branch strategy
- `development`: hosted development branch. Every push triggers a Cloudflare Pages build of this branch only.
- `main`: the stable line. Not built by the `oes-dev` project. Merging to `main` requires explicit owner approval and does not deploy anything.
- Feature work: short-lived branches merged into `development` after review. Other branches do not deploy (`preview_branch_includes = ["development"]`).
- At setup the GitHub repository was empty (no branches, workflows or `supabase/` folder). Only `development` has been pushed; `main` exists only locally until the owner approves pushing it. GitHub currently shows `development` as the default branch because it was pushed first.
- No GitHub Actions workflows exist. The Supabase GitHub integration on the repository has "Deploy to production" turned off.
- The repository contains `supabase/` (migrations, tests, a development seed). If the Supabase GitHub integration's **Automatic branching** were enabled, pushes would run these migrations on Supabase preview branches; it must stay off (checked by the owner in the production project's Project Settings > Integrations > GitHub; Claude has no access to that project). Seed files are never applied by production deployments.

## Cloudflare Pages project configuration (`oes-dev`)
- Source: GitHub `Aresyama/OES` (Cloudflare GitHub app limited to this repository)
- Production branch: `main`, **automatic production deployments: off**
- Preview deployments: **custom, include `development` only**
- Build command: `npm run build`. Output directory: `dist`. Root directory: `/`
- Node.js: 22 (from `.node-version`)
- Environment variables: none required. `CF_PAGES_BRANCH=development` (set by Cloudflare) makes `vite.config.ts` enable `VITE_ENABLE_PROTOTYPE` and `VITE_ENABLE_PROTOTYPE_TOOLS`, which include the prototype and its "Preview time" control. Any other build has prototype mode off. Never add Supabase keys, service-role keys or passwords.
- Preview access (Settings > General > Preview access): **restricted**. Access application "oes-dev - Cloudflare Pages" covers `*.oes-dev.pages.dev` with policy "Allow Members - Cloudflare Pages" (Cloudflare account members, email one-time PIN). Created before the first deployment.
- To let someone else view the site: Cloudflare Zero Trust > Access > Applications > "oes-dev - Cloudflare Pages" > Policies, then add their email to an Allow rule (Free plan: up to 50 users). Do not add "Everyone".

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

## Setup history (2026-12-01)
1. Hosting files committed on `development`; pushed to GitHub after the owner installed the Claude GitHub app (OES only).
2. Owner connected the Cloudflare GitHub app (OES only) and stopped before any dashboard deploy.
3. Claude created `oes-dev` through the Cloudflare API with all automatic deployments off (0 deployments).
4. Owner enabled preview access restriction (Cloudflare Access).
5. Claude set preview builds to `development` only and started the first build: success, preview environment.
6. Owner confirmed the email one-time PIN login. Claude confirmed in the owner's signed-in Chrome that deep links, URL-restored filters and the preview-time control work.

## Unresolved items
- Visitors other than the owner must be added to the Access policy before they can view the site.
- `main` has not been pushed. Decide when to push it, and whether GitHub's default branch should be `main`.
- The bare `https://oes-dev.pages.dev` has no deployment. If production deployments were ever enabled on this project, that URL would not be covered by the preview Access policy (see Cloudflare "Known issues").

## Costs and limits
Cloudflare Pages Free plan: 500 builds per month, 1 build at a time, 20-minute build timeout, 20,000 files per site. Cloudflare Zero Trust Free plan covers up to 50 users. Expected cost: $0. Do not accept any paid plan or payment prompt for this environment.
