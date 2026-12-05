# Completion Report: Phase 005, MeetCairn Identity, Authentication, Attendee Eligibility and Administrator MFA

Date: 2026-12-05. Implemented by Claude Code for review by ChatGPT and the project owner. Details live in docs/AUTHENTICATION.md; this report summarizes.

## 1. Implementation summary
The hosted development site is now a live MeetCairn application. It reads fictional conference content from the development Supabase project, signs people in with a six-digit email code delivered through Resend, verifies their conference registration with a database RPC, and gates `/admin` behind an assignment and authenticator-app MFA (aal2). Prototype mode remains as an explicit build-time demonstration mode; live builds contain no prototype content. All acceptance criteria are met, and the owner verified real email delivery, sign-in, membership matching, MFA enrollment and the MFA challenge on the hosted site.

## 2. MeetCairn identity changes
- App config (`productName` MeetCairn, tagline), HTML title and description, PWA manifest name and description, calendar export PRODID, sign-in, admin and help screens, and the verification email.
- Conference branding is unchanged. No renames of the repository, Supabase or Cloudflare projects, npm package, database identifiers or `conferenceapp:*` storage keys. No logo work.
- The intended domain architecture is documented (meetcairn.app, app., dev., auth.); no DNS or hosting changes were made.

## 3. Important files created or modified
| Area | Files |
|---|---|
| Modes | `src/config/appMode.ts`, `src/config/features.ts`, `src/prototype/prototypeConfig.ts`, `vite.config.ts`, `src/vite-env.d.ts`, `.env.example` |
| Auth | `src/auth/LiveAuthContext.ts`, `LiveAuthProvider.tsx`, `SignInFlow.tsx`, `LiveAccountDialogs.tsx`, `AdminMfa.tsx`, `authCopy.ts`, `authErrors.ts`, `email.ts`, `src/lib/supabase.ts` |
| Access | `src/access/ConferenceAccess.tsx`, `conferenceAccessContext.ts`, `src/state/useAccountSummary.ts` |
| Live data | `src/data/liveMappers.ts`, `src/data/supabaseDataSource.ts`, `src/conference/useConferenceBySlug.ts`, `src/state/ConferenceProviders.tsx`, `src/state/AppProviders.tsx` |
| UI | `src/pages/admin/AdminPage.tsx`, `src/pages/ConfigurationErrorPage.tsx`, `src/pages/attendee/FeatureUnavailablePage.tsx`, `src/components/layout/{ConferenceLayout,AccountButton,SampleDataBanner,AppShell}.tsx`, `AgendaToggle`, Home, More and Help pages, `src/app/routes.tsx` |
| Database | `supabase/migrations/20261205012621_membership_verification.sql`, `20261205013141_rpc_invoker_wrappers.sql`, `supabase/tests/07_membership_verification.sql`, fixture update, `supabase/templates/verification-code.html`, `src/types/database.generated.ts` |
| Hosting | `public/_headers` (CSP), Cloudflare preview environment variables |
| Tests | `src/auth/authUnits.test.ts`, `src/auth/liveAuth.test.tsx`, `src/data/liveData.test.ts`, `src/app/liveMode.test.tsx`, `src/test/fakeSupabase.ts`, `src/test/liveFixtures.ts` |
| Docs | new `docs/AUTHENTICATION.md`; updated CLAUDE.md, README, PROJECT_SPEC, ARCHITECTURE, DATABASE_SCHEMA, SECURITY_MODEL, DEPLOYMENT, DEVELOPMENT_STATUS, DECISIONS (50 to 59) |

## 4. Database migrations and authorization changes
Applied to `njrhqkhmeipbuqptesyx` only, recorded under the versions Supabase assigned (9 migrations total; earlier ones untouched):
- `20261205012621_membership_verification`:
  - New: `private.user_is_eligible(user, conference)` (no grants).
  - Changed (same signatures and grants): `private.is_eligible_attendee` and `private.is_listed_attendee_eligible` now call it.
  - New: the membership verification and consent withdrawal functions.
- `20261205013141_rpc_invoker_wrappers`: privileged bodies moved to `private`; `public` exposes `SECURITY INVOKER` wrappers `verify_conference_membership(uuid) returns text` and `withdraw_directory_consent(uuid) returns void`, `authenticated` only (anon, public and service_role revoked). This resolved a new security-advisor WARN.
- Reviewed: RLS on all 22 tables; table and column grants unchanged; all definer functions use `search_path = ''` with schema-qualified references; `private` is not an exposed schema (owner may confirm under Project Settings > Data API).

## 5. Membership verification implementation
The only input is the conference id. The user comes from `auth.uid()`, the email and its confirmation from `auth.users`. The function:
1. requires a published conference, then a confirmed email;
2. takes a per-user, per-conference advisory lock;
3. reports an existing membership's state without reassigning or reactivating it;
4. otherwise locks the eligible registrant with the same normalized email (`for update`) and inserts the membership with `on conflict do nothing`.

Results: `verified`, `not_matched` (also covering revoked, already claimed by another account and email changed), `unverified_email`, `unavailable`. It never grants administrator rights. Membership creation is audited with the person as actor. The frontend calls it after sign-in, on conference change, on "Try again" and when the tab becomes visible.

## 6. Registration revocation and email-change protections
Eligibility requires: an active, verified membership; an eligible registrant; a published conference; and a confirmed, non-deleted, non-banned Auth user whose **current** `auth.users.email` equals the registration's normalized email. JWT email claims and metadata are ignored, and a pending email change has no effect. Revocation or an email change ends access on the next request. Revoked people keep owner read and delete access and can call `withdraw_directory_consent`, without regaining edit rights. There is no self-service email change; a future administrator correction process is documented in AUTHENTICATION.md.

## 7. Authentication and session management
- Supabase email OTP (`signInWithOtp` with `shouldCreateUser`, then `verifyOtp` with type `email`).
- The specified copy throughout: "Sign in to MeetCairn", "Check your email", plus the invalid-code, rate-limit, network and delivery messages.
- Email validation and trim-plus-lower-case normalization; duplicate-submission guard; numeric one-time-code input that accepts pasted codes.
- 60-second resend courtesy countdown, with server limits authoritative.
- Native Supabase sessions: persistence, refresh, cross-tab sync, restore on reload. `detectSessionInUrl` is off.
- Sign-out uses scope local. Access state resets on identity change, and an explicit loading state avoids flashes of unauthorized content.
- After sign-in, a minimal `user_profiles` row is created (insert-if-missing). It holds no names, no attendee profile, no directory listing and no eligibility.
- Live mode shows "Not available yet" for My Agenda, Attendees and My Profile (Phases 007 and 008), hides agenda controls, and never uses prototype browser data.

## 8. Administrator MFA
`/admin` in live mode, with official Supabase MFA APIs (TOTP):

| State | Shows |
|---|---|
| Guest | "Sign-in required" with the sign-in form |
| Signed in, no assignment | "Access denied" |
| Assigned, aal1 | "Additional verification required": enrollment (QR code plus manual setup key) or a challenge for an existing factor |
| Assigned, aal2 | "Conference administration" placeholder |

Interrupted setup removes only unverified TOTP factors. Secrets are never stored or logged. There is no bypass and no recovery flow. Attendees never need MFA. The owner's project also has "Limit duration of AAL1 sessions" on: users with a factor must complete MFA within 15 minutes of signing in.

## 9. Resend and authentication email configuration
Owner-configured in the dashboard (development project):

| Setting | Value |
|---|---|
| Custom SMTP | `smtp.resend.com`, username `resend`, integration-managed password (not requested) |
| Sender | MeetCairn <no-reply@auth.meetcairn.app> (verified domain `auth.meetcairn.app`, tracking off) |
| Email OTP | 6 digits, 600 seconds |
| Templates | Magic link and Confirm signup both use `supabase/templates/verification-code.html`, subject "Your MeetCairn verification code" |
| URL configuration | Site URL and redirect `https://development.oes-dev.pages.dev` (no wildcard) |
| MFA | TOTP enabled; phone MFA disabled |
| Rate limits | 25 emails/hour; 30 token verifications per 5 min per IP; 30 sign-ups/sign-ins per 5 min per IP; 150 token refreshes per 5 min; minimum interval per user requested at 60 seconds (was 1) |

Capacity and limits: Resend free plan is 100 emails per day and 3,000 per month. Supabase sign-in and verification limits are per IP, which matters for shared venue Wi-Fi. The production plan is in AUTHENTICATION.md.

## 10. Automated frontend test results
`npm run check` passes: typecheck, lint (0 warnings), 12 test files / 191 tests (41 new), build. New coverage:
- App-mode resolution; email and code validation; error classification and copy.
- Initialization; session restoration; profile initialization (the request is actually sent).
- Code request, normalization, duplicate prevention, rate-limit and network errors, invalid and expired codes, resend cooldown, successful verification, change email, sign-out, cross-tab account switching.
- Live content mapping; no `storage_path`; failures with no sample fallback; no simulated directory.
- Live route tree: missing configuration, fictional label, no agenda controls, unavailable pages, unknown conference, stored demo session ignored.
- Eligible and unmatched dialogs with actions; account dialog (email, status, admin link, sign out).
- Admin guest, denied, aal1 enrollment (unverified-factor cleanup, QR, setup key, verify to aal2), existing-factor challenge with a wrong code, aal2 authorized.
- axe checks on the sign-in, result and admin screens.

Bundle check: live builds contain no prototype content (verified on built files); prototype builds still do.

## 11. Database test results
Executed on the development project in rolled-back transactions under real `anon` and `authenticated` roles:

| Suite | Result |
|---|---|
| 01 public content | 29/29 |
| 02 eligibility | 20/20 |
| 03 agendas | 16/16 |
| 04 privacy | 28/28 |
| 05 administration | 35/35 |
| 06 integrity | 26/26 |
| 07 membership verification (new) | 45/45 |

Total **199/199**. The fixture now marks synthetic users as email-confirmed; suites 01 to 06 were rerun after the eligibility change, and suite 07 was rerun after the wrapper migration.

Suite 07 covers:
- Anonymous denial; verified matching identity; nonmatching and unverified identities.
- Spoofed JWT email and metadata.
- Idempotency; duplicate claims (another account takes over the email); cross-conference.
- Unknown, draft and archived conferences.
- Revoked registration before and after claiming; revoked membership not reactivated.
- Pending versus confirmed email change and stale JWT; unconfirmed identity.
- Directory hiding after an email change; consent withdrawal after revocation (idempotent, own row only, no restored editing).
- No admin escalation; admin aal1 versus aal2.

**Not executed:** two genuinely simultaneous claims from separate connections (not possible in a single-session harness). The code path a losing concurrent claim takes is tested, and the registrant row lock plus unique constraints make the outcome deterministic.

## 12. Security and performance advisor results
- Security: one intentional INFO (`organizations` has RLS and no policy; no client grants). The WARN "authenticated SECURITY DEFINER function executable" was resolved by the invoker-wrapper migration.
- Performance: 14 INFO `unused_index` on a near-empty database (kept; re-check with real traffic).

Passing advisors does not establish complete application security.

## 13. Actual email delivery and authentication test results
Owner testing on the hosted site, phone, Gmail, 2026-12-05:

| Test | Result |
|---|---|
| OTP request accepted; MeetCairn email delivered through Resend to the Gmail inbox (not spam) within seconds | Passed |
| First code had 8 digits (OTP length setting not saved); after setting 6, the code was accepted | Passed after fix |
| Real session; restored after reload | Passed |
| Unmatched state for an account without a registration; browsing continued | Passed |
| After provisioning, "Try again" verified the registration (`membership.created` audited) | Passed |
| Account dialog showed email, "Registration verified", admin link | Passed |
| `/admin` at aal1 required verification; TOTP enrollment verified; "Conference administration" at aal2 | Passed |
| Sign-out then sign-in: `/admin` challenged the existing factor (2 verified challenges recorded) | Passed |

Defect found and fixed during this testing: the `user_profiles` initialization request was never sent (supabase-js builders are lazy). It is fixed in `e32fc8f` and the row now exists.

## 14. Tests requiring owner interaction
Done: everything in section 13. Not yet done:
- Delivery to an institutional Humboldt address.
- Testing with Gen as an ordinary attendee (not authorized yet).
- An ineligible second account after provisioning.
- A revocation test on the hosted site (covered by database tests).

## 15. Hosted development deployment status
- `development` deployed in live mode: commits `03d215c` (Phase 005) and `e32fc8f` (fix). Cloudflare preview builds succeeded.
- Preview variables are public values only: `VITE_APP_MODE=live`, the dev Supabase URL and the publishable key. Production deployments remain disabled, with no production variables.
- Cloudflare Access still protects `*.oes-dev.pages.dev`. `main` was not pushed.
- No secrets in tracked files or bundles. The bundle contains the publishable key and supabase-js's key-format check string only.
- No attendee export data is committed.

## 16. Required dashboard configuration
Completed by the owner (see section 9). Pending verification: confirm "Minimum interval per user" was saved as 60 seconds.

## 17. Initial administrator provisioning instructions
Performed 2026-12-05, development project only:
1. The owner signed in on the hosted site.
2. Claude identified the single confirmed Auth user (gmail.com, created 2026-12-05 16:58 UTC) and showed the owner only its domain, prefix and creation time.
3. The owner confirmed it explicitly.
4. Claude inserted one `conference_admins` row for the dev `oes2027` conference and one `conference_registrants` row whose email was copied from the verified Auth record. The email never passed through chat. Both changes were audited.
5. The owner enrolled TOTP at `/admin`.

The same procedure applies to future administrators: assignments are made by a trusted operation, never self-service or hard-coded.

## 18. Deviations from specification
- Dashboard Auth settings were applied by the owner (the Supabase MCP cannot change Auth config); the owner chose this over browser automation.
- Supabase email templates are HTML only; there is no separate plain-text part.
- The membership RPC returns four coarse results (unmatched, revoked, conflict and email-changed all report `not_matched`) to avoid disclosure.
- Live session types map to the prototype's type labels by name; full type handling is Phase 006.
- Live mode labels personal features "Not available yet" instead of hiding their navigation tabs.

## 19. Remaining issues and limitations
- No CAPTCHA yet (required before production).
- Production email and rate-limit capacity needs decisions (see section 20).
- Bundle is about 200 KB gzipped; code splitting is deferred.
- An inert demo-name string remains in live bundles.
- No administrator recovery or self-service email change.
- Simultaneous-claim concurrency not reproduced with two live connections.
- Session lifetime and inactivity policy are not configured yet.

## 20. Required owner actions
1. Confirm "Minimum interval per user" shows 60 seconds and is saved.
2. Before launch, decide email capacity (Resend free plan is 100 per day; opening day may need 350 to 500) and Supabase rate limits for shared venue Wi-Fi (per-IP limits of 30 per 5 minutes).
3. Choose a CAPTCHA provider (hCaptcha or Cloudflare Turnstile) for production.
4. Optionally test a Humboldt address and authorize Gen as an ordinary attendee tester (Claude adds a dev registration only after confirmation).
5. Optionally confirm in the development project that Data API exposed schemas exclude `private`.

## 21. Recommendations for Phase 006
- Complete the live schedule on `createSupabaseDataSource`:
  - conference-specific session types and labels (replace the name-based mapping);
  - `schedule_status` display (rescheduled, canceled);
  - track, room and venue details;
  - speaker pages;
  - announcement time-gating refresh.
- Keep explicit mappers and their unit tests; add loading skeletons and a retry for partial failures.
- Plan Phase 007 (agenda in `agenda_entries` behind `AgendaContext`) and Phase 008 (profiles and directory). Turn `personalFeaturesConnected` on per feature.
- Consider code-splitting supabase-js and the admin route.
- Before production: CAPTCHA, rate-limit and email capacity changes, production SMTP and templates, and a CSP for the production Supabase origin.

## 22. Production infrastructure
The production Supabase project **`azmszfrkufuforbgnpjn` was not accessed, inspected, modified, seeded or deployed to**. All database work targeted `njrhqkhmeipbuqptesyx` (verified URL `https://njrhqkhmeipbuqptesyx.supabase.co`). No production SMTP was configured. Cloudflare production deployments remain disabled. `main` was neither pushed nor merged, and no paid services were added.
