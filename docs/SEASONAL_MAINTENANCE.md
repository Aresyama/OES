# Seasonal maintenance checklist

A practical checklist for the quiet months between now and the June 2027 conference, and for every later season. It consolidates INFRASTRUCTURE_OPERATIONS.md (services, pausing), BACKUP_AND_RECOVERY.md (backups), DEMONSTRATION_GUIDE.md (demonstrations) and PRODUCTION_ACTIVATION_RUNBOOK.md (production). **Prices, limits and pause or restore policies change: check the providers' current pages each time; the figures in these documents were checked on 2026-12-10 and are not guaranteed for 2027.**

Responsible person: the project owner unless stated. Nothing here requires purchases.

## 1. Before entering the quiet period
- [ ] **Release candidate committed and documented:** `development` head matches RELEASE_CANDIDATE.md and COMPLETION_REPORT_PHASE_015A.md section 1; the Cloudflare Pages `oes-dev` deployment of that commit succeeded.
- [ ] **Development migrations match the repository:** Supabase dashboard > Database > Migrations (or `select version from supabase_migrations.schema_migrations order by 1`) lists the 22 versions in RELEASE_CANDIDATE.md section 2. Checked 2026-12-12 (Phase 015A.1).
- [ ] **Provider settings recorded (values, never secrets):** RELEASE_CANDIDATE.md sections 4 and 5, AUTHENTICATION_CAPACITY.md settings table, Cloudflare Access policy members, Turnstile widget name and hostnames, Resend sending domain. Keep a dated copy in the owner's private operations notes.
- [ ] **Authorized backup of development** (BACKUP_AND_RECOVERY.md "Hosted recovery procedure"): optional for development, because its content is fictional except the owner's own test records. If taken, store it encrypted in the owner's approved private location, never in GitHub or project files.
- [ ] **Original branding preserved:** `branding/oes/source/oes-logo-california-master.png` (in Git) and the owner's original file kept in the owner's own storage.
- [ ] **Outstanding owner decisions recorded:** OWNER_DECISIONS.md current.
- [ ] **Production activation procedure recorded:** PRODUCTION_ACTIVATION_RUNBOOK.md current.
- [ ] **Account access:** the owner can sign in to GitHub, Cloudflare, Supabase and Resend, with recovery codes and a second authenticator method stored safely. A second trusted person knows where these are recorded (not the secrets themselves), if the owner decides so.

## 2. During the quiet period
- Let free-tier projects pause naturally. **Do not generate keepalive traffic** (no scheduled pings, no fake sign-ins).
- No routine infrastructure spending is required: Supabase Free, Cloudflare Free, Resend Free.
- Watch for provider emails: Supabase sends a warning before pausing and a notice when paused. A paused free project is restorable from the dashboard for a limited period (90 days at the time of writing); **note the restore deadline in a calendar** and resume before it, or download the backup and Storage objects before it lapses.
- Production `azmszfrkufuforbgnpjn` is already paused: track its restore deadline the same way. Resuming it is part of Phase 015B and needs owner approval.
- Keep account security current: authenticator devices, recovery codes, Cloudflare Access policy limited to named reviewers (never "Everyone").
- Do not deploy, update dependencies or change provider settings unless a decision or a security advisory requires it.

## 3. Before a demonstration (the day before)
Follow DEMONSTRATION_GUIDE.md section 4. In short:
- [ ] **Resume development if paused** (Supabase dashboard > Resume project) and wait until healthy.
- [ ] **Database connectivity:** the development site shows live conference content without the "temporarily unavailable" message.
- [ ] **Authentication and Turnstile:** the security check appears, the code email arrives, sign-in works.
- [ ] **Uploaded files:** the conference logo and a speaker photo display; Admin > Files shows no failed items you intend to use.
- [ ] **Edge Function:** upload a small test image in Admin > Files and see "Checked" (then delete it if unused).
- [ ] **Current application build:** Cloudflare Pages `oes-dev` latest `development` deployment succeeded and its commit matches the release candidate (or a later approved commit).
- [ ] **Demonstration content:** current announcement published; the day you will show looks right.

## 4. Before production activation (Phase 015B, owner approval required)
- [ ] **Recheck current provider pricing, limits and restoration policies** (Supabase, Cloudflare Pages and Access, Resend, Turnstile) and update INFRASTRUCTURE_OPERATIONS.md with the date checked.
- [ ] **Reconfirm billing authorization** and who pays (OWNER_DECISIONS.md D4).
- [ ] **Reconfirm project ownership and administrative access** to the Supabase organization, Cloudflare account, GitHub repository, Resend and the domain registrar.
- [ ] **Review dependencies and security advisories:** `npm audit`, Supabase changelog and security advisories, supabase-js and Vite release notes; apply updates on `development` only with full verification.
- [ ] **Verify release reproducibility:** fresh clone, `npm ci`, `npm run check`, a production-shaped build and `scripts/verify-release-build.mjs` (RELEASE_CANDIDATE.md).
- [ ] **Backups and recovery testing:** production backup plan decided (OWNER_DECISIONS.md D11); restore rehearsal into an approved scratch environment if authorized (BACKUP_AND_RECOVERY.md).
- Then follow PRODUCTION_ACTIVATION_RUNBOOK.md from step 1.
