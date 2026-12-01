# Completion Report: Task 003A, Hosted Development Environment

Date: 2026-12-01. Status: complete. Details: docs/DEPLOYMENT.md.

## 1. Implementation summary
- Git:
  - The GitHub repository `Aresyama/OES` was empty: no branches, no GitHub Actions, no `supabase/` folder.
  - Created branch `development` from the local Phase 003 history and pushed only that branch. The owner installed the Claude GitHub app for OES only.
  - `main` was not pushed or modified (it exists locally only). No history was rewritten.
- Hosting files on `development`:
  - `public/_headers`: CSP, X-Frame-Options DENY, nosniff, Referrer-Policy, Permissions-Policy, COOP, `X-Robots-Tag: noindex, nofollow`, immutable caching for `/assets/*`.
  - `public/robots.txt`: disallow all.
  - `.node-version`: 22.
  - Client-side routes rely on the Pages fallback to `index.html` (no `404.html`), verified.
- Prototype on the hosted site:
  - The "Prototype preview · Sample conference content" banner shows on every page.
  - The "Preview time" control is enabled only for builds of the `development` branch (`CF_PAGES_BRANCH` sets `VITE_ENABLE_PROTOTYPE_TOOLS` in `vite.config.ts`).
  - The design system preview remains local-only.
- Cloudflare Pages project `oes-dev`, created through the Cloudflare API:
  - Source `Aresyama/OES`. Build `npm run build`, output `dist`, root `/`.
  - Production branch `main` with automatic production deployments OFF.
  - Preview deployments: custom, `development` only.
  - It was created with every deployment type off. The owner enabled preview access restriction before the first build, and only then were `development` builds turned on.
- Access: Cloudflare Access application "oes-dev - Cloudflare Pages" covers `*.oes-dev.pages.dev`, with the "Allow Members" policy (email one-time PIN).
- Documentation: new `docs/DEPLOYMENT.md`. Updated DEVELOPMENT_STATUS, DECISIONS (34 to 37), README and CLAUDE.md (deployment rules).

## 2. Development website URL
https://development.oes-dev.pages.dev (sign-in required). The bare `oes-dev.pages.dev` has no deployment.

## 3. Required owner actions
- Add any additional viewers' emails to the Access policy: Zero Trust > Access > Applications > "oes-dev - Cloudflare Pages".
- Decide when to push `main` and whether GitHub's default branch should be `main` (currently `development`, because it was the first branch pushed).
- Optional: in Supabase, confirm the GitHub integration's "Automatic branching" is off. "Deploy to production" is already off, and the repo has no `supabase/` folder.

## 4. Verification results
- Local: `npm run check` passed (typecheck, lint, 144 of 144 tests, build). Ran the build under the Pages runtime (`wrangler pages dev`):
  - All nested routes return the app on direct load.
  - All headers are present.
  - The security policy caused no violations.
  - Fonts load, the calendar file downloads, and the agenda persists after refresh.
- Cloudflare build `85ae8df5`: environment preview, branch `development`, commit `6ba3e55`. Node 22.23.4, `npm clean-install`, vite build succeeded, 17 files uploaded, all stages succeeded.
- Access: the owner opened the site in a private window, received the email one-time PIN and signed in. Automated tools without a session could not load the site.
- HTTPS: served on `*.pages.dev` over HTTPS.
- Hosted app in the owner's signed-in Chrome:
  - A direct load of `/c/oes2027/sessions/s-d2-field` rendered the full session.
  - `/c/oes2027/schedule?day=d2&track=trk-tour` restored the day and track filter.
  - The preview-time control is present.
- Mobile responsiveness: verified in Phase 003 at 320 to 1440px and at 200% text. The hosted build is the same code.
- No production deployment: production deployments are disabled, the deployment list showed only the preview, and the bare pages.dev URL returns an error.
- Automatic deployment: preview builds are triggered by pushes to `development` only. Pushing this report and the doc updates triggers the next automatic build.
- Secrets: the code and built output contain no Supabase keys, project URLs, passwords or tokens. The app makes no Supabase calls.

## 5. Viewing on a phone
1. Open https://development.oes-dev.pages.dev in Safari or Chrome.
2. Enter your email (jason.gosch@gmail.com) and tap to send a code.
3. Enter the 6-digit code from the email (check spam). The sign-in lasts for the Access session duration; then repeat.
4. Optional: add to the home screen (iPhone: Share > Add to Home Screen; Android: menu > Add to Home screen).
5. Use the yellow banner's "Preview time" to see before, during and after states. Use Account > Demo sign-in to try the agenda and directory.

## 6. Production environment
Untouched:
- No production Pages project exists.
- Production deployments are off on `oes-dev`.
- `main` was not pushed.
- Neither Supabase project (production `azmszfrkufuforbgnpjn`, development `njrhqkhmeipbuqptesyx`) was accessed or modified.

## 7. Costs and limitations
- $0. Cloudflare Pages Free plan: 500 builds per month, 1 concurrent build, 20-minute build timeout, 20,000 files. Cloudflare Zero Trust Free: up to 50 users. No paid services, domains or subscriptions.
- Limitations:
  - Viewers must be added to the Access policy one by one.
  - The noindex header and robots.txt must be revisited before any production launch.
  - Data persists only in each viewer's browser (prototype).
