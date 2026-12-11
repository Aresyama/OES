# Deployment: Hosted Development Environment

Status (2026-12-01): **live and access-restricted** at https://development.oes-dev.pages.dev (first build `85ae8df5`, commit `6ba3e55`).

## Environments
| Environment | Git branch | Hosting | Data | Access |
|---|---|---|---|---|
| Local development | any | `npm run dev` | Fictional prototype | Local only |
| **Hosted development** | `development` | Cloudflare Pages project `oes-dev` (preview deployment of branch `development`) | Live mode: Supabase development project `njrhqkhmeipbuqptesyx` (fictional seed data) | Cloudflare Access (Pages access policy, email one-time PIN), then MeetCairn sign-in |
| Production (future) | `main` (TBD) | Separate Cloudflare Pages project, not created | Supabase production `azmszfrkufuforbgnpjn` (future) | Public, after university review |

Since Phase 005 the hosted development site runs in live mode against the development Supabase project only. The production Supabase project is never used by development builds.

## Development site URL
**https://development.oes-dev.pages.dev** (always the latest `development` build). Each build also gets a permanent hash URL such as `https://85ae8df5.oes-dev.pages.dev`; these are covered by the same Access policy.

The bare `https://oes-dev.pages.dev` (the Pages "production" slot) intentionally has no deployment: production deployments are disabled for this project.

## Git branch strategy
- `development`: hosted development branch. Every push triggers a Cloudflare Pages build of this branch only.
- `main`: the stable line. Not built by the `oes-dev` project. Merging to `main` requires explicit owner approval and does not deploy anything.
- Feature work: short-lived branches merged into `development` after review. Other branches do not deploy (`preview_branch_includes = ["development"]`).
- At setup the GitHub repository was empty (no branches, workflows or `supabase/` folder). Only `development` has been pushed; `main` exists only locally until the owner approves pushing it. GitHub currently shows `development` as the default branch because it was pushed first.
- No GitHub Actions workflows exist. The Supabase GitHub integration on the repository has "Deploy to production" turned off.
- The repository contains `supabase/` (migrations, tests, a development seed). If the Supabase GitHub integration's **Automatic branching** were enabled, pushes would run these migrations on Supabase preview branches; it must stay off (owner confirmed 2026-12-01: off, and not available on the current plan; Deploy to production off; working directory `.`). Seed files are never applied by production deployments.

## Cloudflare Pages project configuration (`oes-dev`)
- Source: GitHub `Aresyama/OES` (Cloudflare GitHub app limited to this repository)
- Production branch: `main`, **automatic production deployments: off**
- Preview deployments: **custom, include `development` only**
- Build command: `npm run build`. Output directory: `dist`. Root directory: `/`
- Node.js: 22 (from `.node-version`)
- Environment variables (preview environment only, public values): `VITE_APP_MODE=live`, `VITE_SUPABASE_URL=https://njrhqkhmeipbuqptesyx.supabase.co`, `VITE_SUPABASE_PUBLISHABLE_KEY` (publishable key). `CF_PAGES_BRANCH=development` (set by Cloudflare) makes `vite.config.ts` set `VITE_SAMPLE_DATA_NOTICE=true`; without `VITE_APP_MODE` the branch would build the prototype (with "Preview time"). Production environment variables: none. Never add service-role keys, secret keys or passwords.
- Preview access (Settings > General > Preview access): **restricted**. Access application "oes-dev - Cloudflare Pages" covers `*.oes-dev.pages.dev` with policy "Allow Members - Cloudflare Pages" (Cloudflare account members, email one-time PIN). Created before the first deployment.
- To let someone else view the site: Cloudflare Zero Trust > Access > Applications > "oes-dev - Cloudflare Pages" > Policies, then add their email to an Allow rule (Free plan: up to 50 users). Do not add "Everyone".

## Hosting files
- `_headers` is generated at build time (`deploy/securityHeadersPlugin.ts`, Phase 014): CSP limited to the build's Supabase origin (and Turnstile when `VITE_TURNSTILE_SITE_KEY` is set), `nosniff`, `X-Frame-Options: DENY`, `Referrer-Policy`, `Permissions-Policy`, COOP/CORP, HSTS, `X-Robots-Tag: noindex, nofollow` unless `DEPLOY_ALLOW_INDEXING=true`, immutable `/assets/*` and `no-cache` for the entry, worker and manifest. Details: SECURITY_REVIEW.md.
- Install identity and icons come from `branding/<brand>/` (`VITE_INSTALL_BRAND`; the `development` branch uses `oes`). Details: BRANDING.md.
- Optional build variable `VITE_TURNSTILE_SITE_KEY` (public) enables the sign-in security check (AUTHENTICATION_CAPACITY.md). Production activation: PRODUCTION_ACTIVATION_RUNBOOK.md (release builds are checked by `deploy/releaseGuard.ts`).
- `public/robots.txt`: disallow all.
- SPA routing: no `404.html` exists, so Pages serves `index.html` for unknown paths and React Router handles them. No `_redirects` needed.
- `.node-version`: `22`.

## What the hosted development build includes
- Live MeetCairn app reading the development database (public content), with the "Development site · Fictional sample conference data" banner.
- Real email-code sign-in, conference membership verification, and `/admin` with authenticator MFA (see AUTHENTICATION.md).
- Excluded: fictional prototype code and data, the design system preview (`/dev/design`, local dev server only) and all secrets.
- To return the hosted site to the prototype, remove `VITE_APP_MODE` (or set it to `prototype`) in the preview environment and redeploy.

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
