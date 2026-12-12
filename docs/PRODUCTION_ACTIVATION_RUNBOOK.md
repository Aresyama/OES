# Production activation runbook (Phase 015B)

One ordered procedure for bringing the Outdoor Economy Summit 2027 release candidate into production. It replaces the checklist in PRODUCTION_DEPLOYMENT.md and links to the detailed documents only where a step needs them. **Do not start it without the owner's explicit written approval (step 1). It was not executed in Phase 015A.**

Roles used below:
- **Owner:** project owner (Jason). Approves every step and holds all provider accounts.
- **Operator:** a trusted technical person acting for the owner (the owner themselves or Claude Code under the owner's supervision). Claude Code never connects MCP to production; anything run against production is run by the owner, or by Claude with commands the owner reviews and executes.
- **Organizer:** authorized conference organizer (OWNER_DECISIONS.md D5).

Placeholders: `<PROD_REF>` = `azmszfrkufuforbgnpjn`; `<DOMAIN>` = `oes.meetcairn.app` (OWNER_DECISIONS.md D3, 2026-12-11; `meetcairn.app` itself stays the platform address). Each year is a new conference under the same domain (`/c/oes2027`, `/c/oes2028`).

Every step has the same five parts: **Who**, **Needs** (prerequisites), **Approval**, **Verify**, **If it fails**. Record the date, who did it and the result of each step in the Phase 015B completion report.

## A. Infrastructure

### 1. Explicit owner approval to activate production
- Who: Owner.
- Needs: OWNER_DECISIONS.md items marked "before private preparation" decided; RELEASE_CANDIDATE.md current.
- Approval: written approval naming Phase 015B, the release candidate commit and the steps authorized.
- Verify: approval recorded in the Phase 015B thread or report.
- If it fails: stop; nothing has changed.

### 2. Current provider pricing and billing approval
- Who: Owner (operator gathers current prices).
- Needs: current Supabase, Cloudflare and Resend pricing, limits and pause policies checked on the day (SEASONAL_MAINTENANCE.md section 4).
- Approval: owner (and institution, if applicable) approves the plan and spending: for example Supabase Pro during preparation and the event, Resend Pro for the event month (OWNER_DECISIONS.md D4). Free tier is acceptable for private preparation only if the owner accepts pausing and no downloadable backups.
- Verify: billing owner and payment method recorded; plan purchased only after approval.
- If it fails: continue on Free only for private preparation; record the risk.

### 3. Production project restoration
- Who: Owner (Supabase dashboard).
- Needs: steps 1 and 2.
- Approval: step 1.
- Verify: project `<PROD_REF>` shows healthy; region and Postgres version recorded; the project is within its restore window (a free project paused too long can no longer be resumed; then only its backup can be downloaded).
- If it fails: if the restore window has lapsed, download the backup and Storage objects, then ask the owner whether to create a new project (a new project needs separate approval and changes `<PROD_REF>` everywhere below).

### 4. Inspect and back up the existing production state
- Who: Owner or operator (SQL Editor on production, read-only queries).
- Needs: step 3.
- Approval: step 1.
- Verify: record `select version from supabase_migrations.schema_migrations` (expected: none or a subset of the repository versions), table list of `public`, count of `auth.users` and Storage buckets. If anything exists, take the backup in BACKUP_AND_RECOVERY.md "Hosted recovery procedure" to the approved destination before continuing.
- If it fails: unexpected tables or migrations not in the repository: stop and decide with the owner; never drop or reset without explicit approval.

### 5. Apply the verified migrations
- Who: Operator from the owner's computer: `supabase link --project-ref <PROD_REF>` then `supabase db push` (or a reviewed SQL Editor apply script generated from the repository files).
- Needs: dependency and advisory review done (SEASONAL_MAINTENANCE.md section 4); `npm run check` passes on the release candidate; step 4 clean.
- Approval: step 1 names the commit whose migrations are applied.
- Verify: step 6.
- If it fails: a migration runs in a transaction and rolls back on error; fix forward in a new migration on `development` first, never by editing an applied migration. **Never apply `supabase/seeds/development.sql`.**

### 6. Verify migration history and generated schema
- Who: Operator.
- Needs: step 5.
- Approval: none extra.
- Verify: `schema_migrations` lists exactly the repository versions (22 at this release candidate, through `20261212170000_phase015a1_saved_contacts`, including the two empty Phase 010 placeholders); `supabase gen types typescript --project-id <PROD_REF>` equals `src/types/database.generated.ts` apart from its header; `ALL_SUITES.sql` passes (it rolls back and leaves no data); security and performance advisors show only the findings listed in RELEASE_CANDIDATE.md section 2.
- If it fails: stop before any data or configuration; compare with development and fix on `development` first.

### 7. Storage configuration
- Who: Operator.
- Needs: step 6.
- Approval: none extra.
- Verify: bucket `conference-assets` exists, private, 25 MB, PNG/JPEG/WebP/PDF; policies on `storage.objects` as on development (select for administrators, sign for published assets, insert for pending uploads, delete for unused, no update).
- If it fails: the bucket comes from migrations; re-check step 6 rather than editing the bucket by hand.

### 8. Deploy the trusted file-validation Edge Function
- Who: Operator: `supabase functions deploy validate-conference-asset --no-verify-jwt --project-ref <PROD_REF>`; secret `ALLOWED_ORIGINS=https://<DOMAIN>` (Dashboard > Edge Functions > Secrets).
- Needs: step 7; domain decided.
- Approval: step 1.
- Verify: function listed with Verify JWT off; a request without a token returns 401 (`curl -X POST https://<PROD_REF>.supabase.co/functions/v1/validate-conference-asset`); full upload check in step 21.
- If it fails: uploads stop at "could not be checked" and nothing is published (safe). Redeploy from the release candidate files.

### 9. Production authentication configuration
- Who: Owner (Dashboard > Authentication).
- Needs: step 6.
- Approval: step 1.
- Verify: settings match AUTHENTICATION_CAPACITY.md "proposed production values" for the **preparation period** (rate limits can stay moderate until the event window): email OTP on, 6 digits, 600 s, 60 s interval, template `supabase/templates/verification-code.html` for Magic link and Confirm signup, TOTP MFA on, Site URL and redirect URLs `https://<DOMAIN>` only, **"Allow new users to sign up" off** for private preparation (section B).
- If it fails: settings are reversible in the dashboard; record what was changed.

### 10. SMTP configuration and test emails
- Who: Owner (Resend and Supabase SMTP settings).
- Needs: step 9; Resend domain verified (existing `auth.meetcairn.app`, or a new sender domain if the production domain differs, which needs DNS in step 15 first).
- Approval: plan per step 2.
- Verify: send a code to the owner's address and one organizer address; the email arrives from the production sender within a minute, shows the code only, no tracking.
- If it fails: Supabase falls back to its own limited sender only when custom SMTP is off; do not proceed to organizer onboarding until custom SMTP works.

### 11. Production Turnstile configuration
- Who: Owner (Cloudflare Turnstile, Supabase CAPTCHA settings).
- Needs: domain decided.
- Approval: step 1.
- Verify: new widget for `<DOMAIN>` only (never reuse "OES Development"); site key goes in step 13; secret goes only in Supabase > Authentication > Bot and Abuse Protection. **Turn enforcement on only after step 17 shows the challenge on the deployed site**; then sign in again to confirm.
- If it fails: turn enforcement off in Supabase (sign-in works without the challenge) and fix the site key.

### 12. Administrator provisioning and MFA
- Who: Operator (SQL Editor) with the owner's confirmation; each administrator enrolls their own authenticator.
- Needs: steps 9 and 10; the conference exists (step 19) for conference assignment, so this step is completed after step 19 for assignments and creation authority (AUTHENTICATION.md "First administrator provisioning", CONFERENCE_LIFECYCLE.md section 7).
- Approval: owner names each administrator (OWNER_DECISIONS.md D5).
- Verify: each administrator signs in, enrolls TOTP at `/admin`, sees only their conference; a second authenticator or recovery path is documented for at least two administrators.
- If it fails: remove the assignment; nobody shares accounts or authenticator devices.

### 13. Required environment variables
- Who: Owner (new Cloudflare Pages project, Production environment).
- Needs: steps 3 and 11.
- Approval: step 1.
- Verify: exactly the production column of RELEASE_CANDIDATE.md section 4: `VITE_APP_MODE=live`, `VITE_SUPABASE_URL=https://<PROD_REF>.supabase.co`, `VITE_SUPABASE_PUBLISHABLE_KEY`, `VITE_INSTALL_BRAND=oes`, `VITE_TURNSTILE_SITE_KEY`; `DEPLOY_ALLOW_INDEXING` unset. No secret key anywhere. The build guard stops the build if any required value is missing or points at development.
- If it fails: correct the variables and retry the deployment.

### 14. Production Cloudflare Pages configuration
- Who: Owner.
- Needs: step 13. **The preparation-stage access restriction (section B, B1) is in place before the first deployment.**
- Approval: step 1. Never enable production deployments on `oes-dev`.
- Verify: new Pages project connected to `aresyama/OES`, production branch `main`, preview deployments off (or limited and protected), build command `npm run build`, output `dist`, Node 22.
- If it fails: delete nothing; pause deployments in the project settings.

### 15. Production domain and DNS
- Who: Owner (registrar and Cloudflare DNS).
- Needs: domain approved (D3); step 14.
- Approval: owner, explicitly for each DNS change.
- Verify: custom domain active on the new Pages project, HTTPS certificate issued; `curl -I https://<DOMAIN>` shows the security headers.
- If it fails: remove the custom domain from the Pages project; DNS records can be reverted.

### 16. OES installation branding
- Who: Operator.
- Needs: step 13 (`VITE_INSTALL_BRAND=oes`).
- Approval: none extra.
- Verify: before deployment, a local production-shaped build passes `node scripts/verify-release-build.mjs --brand oes --supabase-url https://<PROD_REF>.supabase.co`; after deployment, `https://<DOMAIN>/manifest.webmanifest` names "Outdoor Economy Summit" / "OES" and the OES icons load.
- If it fails: fix the variable and redeploy; never edit generated files by hand.

### 17. Production build and deployment
- Who: Owner (merge) and Cloudflare Pages (build).
- Needs: steps 13 to 16; `development` verified at the approved commit.
- Approval: **explicit owner approval to merge `development` into `main`** (step 1 may grant it; otherwise ask separately).
- Verify: Pages build log shows no release guard error; the site loads behind the preparation restriction; `/sw.js` shows a build id; then complete step 11 enforcement.
- If it fails: Pages > Deployments > roll back to the previous deployment (none exists for the first deployment: leave the site behind the restriction). Service worker emergency removal: `VITE_SERVICE_WORKER=off` build (PWA.md).

### 18. Verify no fictional development data
- Who: Operator (SQL Editor, read-only).
- Needs: step 17.
- Approval: none extra.
- Verify: `select slug, status from public.conferences` returns no `oes2027` development rows or other fictional conferences; `select count(*) from auth.users where email like '%@example.test'` is 0; no registrants, memberships or directory listings exist yet; the site shows no "Development site" banner (release build check already refuses it in the bundle).
- If it fails: stop; investigate how data arrived (seed must never be applied); remove only with owner approval.

### 19. Create the actual conference in Draft
- Who: Operator grants creation authority to the owner (CONFERENCE_LIFECYCLE.md section 7); the owner creates the conference.
- Needs: steps 12 (owner account), 18; official name and dates (D1) or "to be announced" values.
- Approval: owner.
- Verify: conference status **Draft**; not visible signed out (`/c/<slug>` shows not found); administrators assigned (complete step 12); OES logo uploaded and passes "Check file"; brand colors set (BRANDING.md).
- If it fails: a draft conference can be edited or archived; nothing is public.

### 20. Authorized organizer access
- Who: Operator creates organizer Auth accounts (section B, B2) and assigns them; organizers enroll MFA.
- Needs: step 19; organizer list approved (D5).
- Approval: owner, per organizer.
- Verify: each organizer reaches only their conference administration; organizers are in the preparation access list (B1).
- If it fails: remove the assignment and the access-list entry.

### 21. Production smoke and security testing
- Who: Operator and owner.
- Needs: steps 17 to 20.
- Approval: none extra (no real attendee data is used).
- Verify: no CSP errors on attendee, sign-in, administration and upload pages; response headers match SECURITY_REVIEW.md with the production Supabase origin; sign-in with Turnstile; administrator MFA, 30-minute lock and 8-hour reauthentication; file upload reaches "Checked", a renamed text file is refused; signed-out visitors cannot see the draft conference; an unregistered address cannot create an account while sign-ups are off; PWA install on Android and iPhone; performance re-measured on the domain (PRODUCTION_READINESS.md).
- If it fails: fix on `development`, re-verify, redeploy; nothing is public yet.

### 22. Backup and rollback verification
- Who: Owner (or operator) from the owner's computer.
- Needs: step 21; backup destination approved (D11).
- Approval: owner.
- Verify: first logical dump and Storage copy with manifest (BACKUP_AND_RECOVERY.md); restore into a local database succeeds and passes the integrity queries; if on Pro, a daily backup is listed; Pages rollback target identified.
- If it fails: production stays private until a backup works.

## B. Private production preparation (between activation and public launch)
Organizers populate the real conference while the public cannot use the site. **Draft status alone is not enough:** it hides the conference from conference pages, but the Supabase Auth endpoints are public and would let anyone create an account, and the site itself would load for anyone.

B1. **Site restriction (Cloudflare Access on the production Pages project and domain):** an Access application covering `<DOMAIN>` with an Allow policy listing only the owner and the approved organizers (and approved reviewers). It is a short, named list; ordinary attendees are never added. Never "Everyone".

B2. **Account restriction (Supabase Auth):** "Allow new users to sign up" off during preparation. The operator creates each organizer's account in Dashboard > Authentication > Users > Add user (email only, no password, auto-confirm). Existing users still sign in with email codes; unknown addresses cannot create accounts through the public API. Verify in step 21 that an unknown address is refused (the app shows "Something went wrong while signing in"; only organizers behind B1 can reach the form) and that organizers can sign in.

B3. **Content:** organizers follow ORGANIZER_GUIDE.md and publish the approved privacy notice (PRIVACY_NOTICE_DRAFT.md) as a Conference information item: program, speakers, venues, information, resources, sponsors, logo, colors, registration destination (official values only; unknown values stay "to be announced"). Speaker photos and PDFs pass the server check. Speaker-account links wait until speakers have accounts after launch.

B4. **No participant data yet:** no registration import and no manual registrations of real attendees until the participant data-handling authorization exists (OWNER_DECISIONS.md D7). Development data is never copied into production, wholesale or in part; only content re-entered by organizers or imported from approved sources.

B5. **Removal before public launch** (part of PUBLIC_LAUNCH_CHECKLIST.md, after the publication decision):
1. Turn "Allow new users to sign up" on (with the event-window rate limits when appropriate).
2. Delete the Cloudflare Access application for `<DOMAIN>` (or change it to bypass for the attendee site while keeping `/admin` protected only if the owner decides so; attendees must never need Access).
3. Verify from a device and network not on the list, signed out, in a private window: the home page loads without an Access prompt, a new address can request a code and sign in, the published conference is visible, `/admin` still requires an administrator with MFA.
4. Record the date and result.

## C. After activation
Event operations (monitoring, deployment freeze, rollback) are in INFRASTRUCTURE_OPERATIONS.md. Public launch is a separate decision: PUBLIC_LAUNCH_CHECKLIST.md.
