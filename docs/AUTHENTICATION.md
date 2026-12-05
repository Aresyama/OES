# Authentication

How MeetCairn signs people in, decides what they may do in a conference, and protects administrator access. Database authorization details: [SECURITY_MODEL.md](SECURITY_MODEL.md).

## Platform identity
- **MeetCairn** is the platform: a reusable conference and event companion. Tagline: *Find your way through every event.* Primary domain: `meetcairn.app`.
- Each conference keeps its own name and branding (Outdoor Economy Summit 2027 is the first event using MeetCairn). Authentication screens and emails use platform-neutral MeetCairn branding because many conferences will share one sign-in.
- The owner intends MeetCairn to be independently maintained and possibly licensed later; that is the owner's stated intention, not a verified legal or institutional determination.
- Internal identifiers are unchanged on purpose: GitHub `Aresyama/OES`, Supabase projects, Cloudflare project `oes-dev`, the npm package name, database identifiers and browser storage keys (`conferenceapp:*`).

### Intended domains (not configured yet)
| Domain | Purpose |
|---|---|
| `meetcairn.app` | Public platform website |
| `app.meetcairn.app` | Production conference application (`/c/:conferenceSlug`, e.g. `https://app.meetcairn.app/c/oes2027`) |
| `dev.meetcairn.app` | Possible future development site |
| `auth.meetcairn.app` | Transactional authentication email (configured by the owner in Resend) |

The development site stays at `https://development.oes-dev.pages.dev`.

## Modes
The build-time **app mode** (`VITE_APP_MODE`, `src/config/appMode.ts`) is the only switch. URL parameters, browser storage and other client input cannot change it.

| | Prototype | Live |
|---|---|---|
| Content | Fictional local data | Supabase (RLS) |
| Sign-in | Simulated demo account | Supabase Auth email code |
| Personal agenda | Local browser storage (demo account) | `agenda_entries` in Supabase, owner-only RLS, additions require eligibility (Phase 007) |
| Directory, profile | Local browser storage (fictional) | `attendee_profiles` and the `attendee_directory` projection (Phase 008), memory only |
| Default | `npm run dev`, tests | Every build |
| Missing Supabase config | n/a | "This site is not available right now" (never falls back to sample data) |

Live builds contain no fictional content code (dead-code elimination, verified on the built bundle). Prototype browser data is never read in live mode, and the simulated account carries no JWT, so it can never reach database authorization. The hosted development site is live and shows "Development site · Fictional sample conference data" (`VITE_SAMPLE_DATA_NOTICE`).

## Architecture
- `src/lib/supabase.ts`: typed client; Supabase handles session persistence (localStorage), token refresh and cross-tab sync; `detectSessionInUrl` is off because sign-in uses codes, not links.
- `src/auth/LiveAuthProvider.tsx`: session restore, auth-state subscription, code request and verification, sign-out (`scope: 'local'`), assurance level (aal1 or aal2). It stores nothing itself and logs no sessions, emails or codes.
- `src/auth/SignInFlow.tsx`: email step, then code step (shared by the conference dialog and the admin page).
- `src/access/ConferenceAccess.tsx`: per-conference access, separate from authentication. It calls the membership RPC and reads the caller's own admin assignment, resets on identity change, and re-checks when the tab becomes visible.
- `src/auth/LiveAccountDialogs.tsx`: sign-in, verification result and account dialogs for conference pages.
- `src/pages/admin/AdminPage.tsx` and `src/auth/AdminMfa.tsx`: administrator entry point and authenticator-app MFA.

Conference access states: guest; signed in but not matched (a normal state, the person keeps browsing public content); eligible attendee; assigned administrator needing MFA; administrator at aal2. Attendee and administrator access are independent; a person may have both.

## Email code sign-in
1. "Sign in to MeetCairn": the person enters the email they registered with. It is trimmed and lower-cased only (no Gmail dot or plus-address changes) and validated, and double submission is blocked.
2. `supabase.auth.signInWithOtp({ email, options: { shouldCreateUser: true } })`. The UI says the code was *requested*, not delivered.
3. "Check your email": one input (`inputmode=numeric`, `autocomplete=one-time-code`, pasting with spaces works). `verifyOtp({ email, token, type: 'email' })`.
4. Resend is offered after a 60-second courtesy countdown; Supabase enforces the real limits. "Change email address" returns to step 1.
5. On success the app creates the minimal `user_profiles` row (insert-if-missing), then verifies conference membership.

No passwords, no Google account, no custom codes or tokens. Error copy (from the specification) covers invalid or expired codes, rate limits and network failures; raw server messages are never shown. Registration eligibility is never revealed before sign-in, because any email can request a code.

## Email template
`supabase/templates/verification-code.html` is used for both the **Magic link** (returning users) and **Confirm signup** (first sign-in) templates, subject "Your MeetCairn verification code". It shows `{{ .Token }}` prominently and says the code expires in 10 minutes (matching OTP expiry 600 s). It contains no links, images, tracking, marketing, conference or university branding. Supabase templates are HTML only; there is no separate plain-text part.

## Resend configuration (owner-configured)
Custom SMTP on the development project: host `smtp.resend.com`, username `resend`, password managed by the Resend integration (never requested or stored here), sender **MeetCairn <no-reply@auth.meetcairn.app>**, verified sending domain `auth.meetcairn.app`, click and open tracking disabled. No application code sends email.

## Membership verification
`public.verify_conference_membership(conference_id)` is a `SECURITY INVOKER` wrapper; the logic lives in `private.verify_conference_membership` (`SECURITY DEFINER`, `search_path = ''`). Only `authenticated` may execute it.
- **Input:** the conference id only. The user id comes from `auth.uid()`, the email and its confirmation from `auth.users` (never the JWT or metadata).
- **Steps:** require published conference → require confirmed email → serialize per user and conference (advisory lock) → if a membership already exists, report its current state without reassigning or reactivating → lock the eligible registrant with the same normalized email (`for update`) → insert the membership (`on conflict do nothing`, so a concurrent or earlier claim by another account loses cleanly).
- **Returns:** `verified`, `not_matched` (also covers revoked memberships, registrations claimed by another account and email changes, so nothing is disclosed), `unverified_email`, or `unavailable`.
- It never grants administrator rights. Membership creation is audited with the person as actor.

## Revocation and email changes
`private.user_is_eligible` (used by every attendee policy) requires an active, verified membership, an eligible registrant, a published conference, and a confirmed, non-deleted, non-banned Auth user whose **current** email (in `auth.users`) still matches the registration. Consequences, all covered by database tests:
- Revoking the registrant or membership removes access on the next request, whatever sessions exist.
- A pending email change (`auth.users.email_change`) changes nothing until confirmed; once the Auth email changes, access ends even while the old JWT still carries the old email, and verification does not move the registration to the new address.
- Revoked people can still read and delete their own profile and agenda entries, and can call `public.withdraw_directory_consent(conference_id)` to turn off directory listing and email sharing. They cannot otherwise edit.

There is no self-service email change. **Future controlled process:** an administrator (aal2) corrects `conference_registrants.registration_email` after checking identity with the registration source. If a membership is attached to the wrong account, a trusted operator revokes it and the person verifies again; conflicts (two accounts claiming one registration) are resolved manually and audited.

## Administrator MFA
Administrator access requires real sign-in, a `conference_admins` row and `aal2`. The `/admin` page:
- Guest: "Sign-in required" with the sign-in form.
- Signed in without an assignment: "Access denied".
- Assigned at aal1: "Additional verification required". With no verified factor, the page offers authenticator-app enrollment: `mfa.enroll({ factorType: 'totp' })`, a QR code and a manual setup key, then `mfa.challengeAndVerify`. With a verified factor, it shows a code challenge. An interrupted setup is recovered by removing only **unverified** authenticator factors; verified factors are never removed.
- Assigned at aal2: "Conference administration" placeholder.

Setup secrets and QR codes live only in component state while visible; nothing is stored or logged. There is no bypass and no self-service recovery. Route guards are not the security boundary: RLS requires the assignment and aal2 for every privileged operation. Attendees never need MFA.

## First administrator provisioning
Administrator assignment is a trusted operation, never self-service, and nothing in the app hard-codes anyone's email.
1. The owner signs in on the hosted development site (email code).
2. Claude finds the verified development Auth user through a trusted query and shows the owner the account (email domain and creation time) for confirmation.
3. After explicit confirmation, Claude inserts one `conference_admins` row for the development OES conference only (audited).
4. The owner opens `/admin`, enrolls an authenticator app, and verifies.

An attendee membership is not needed to be an administrator. Testers (including Gen) are ordinary attendees only, never administrators or Supabase team members.

## Hosted testing
Site: https://development.oes-dev.pages.dev (Cloudflare Access, then the app). Preview environment variables: `VITE_APP_MODE=live`, `VITE_SUPABASE_URL=https://njrhqkhmeipbuqptesyx.supabase.co`, `VITE_SUPABASE_PUBLISHABLE_KEY` (public). The CSP allows connections only to that Supabase origin.

Checklist:
1. Sign in with a real email; confirm the MeetCairn email arrives (check spam), the code works, and a refresh keeps you signed in.
2. Without a registration: "We couldn't match your conference registration." appears, and browsing still works.
3. With an approved development registration: "You're signed in." appears.
4. Account dialog: your email, access status, sign out.
5. Administrator: `/admin` at aal1 asks for verification; enroll; aal2 shows "Conference administration"; signing out and back in asks for the authenticator code again.
6. Delivery problems: Resend dashboard logs (no credentials or codes are shared).

## Rate limits and capacity
| Limit | Default | Source |
|---|---|---|
| Resend free plan | 100 emails per day, 3,000 per month; sending pauses at the cap | Resend |
| Supabase emails sent (custom SMTP) | 30 per hour, project-wide, adjustable | Supabase |
| Supabase per-user email interval | 1 per 60 seconds per address | Supabase |
| Sign-ups and sign-ins (`/otp`) | 30 per 5 minutes **per IP address** | Supabase |
| Code verification (`/verify`) | 30 per 5 minutes **per IP address** | Supabase |
| MFA challenge and verify | 15 per minute per IP, not adjustable | Supabase |

Development values (owner-reported, 2026-12-05): 25 emails/hour, 30 verifications and 30 sign-ins per 5 minutes per IP, 150 token refreshes per 5 minutes, minimum interval per user 60 seconds (changed from 1). Development testing fits within these.

**Production plan for about 250 attendees** (owner decisions; no paid upgrade without approval):
- **Email volume:** 250 first sign-ins, plus about 30% resends and later re-sign-ins on new devices, is roughly 350 to 500 emails clustered around opening day. That exceeds the Resend free daily cap of 100. Options: Resend Pro for the event month, or encourage sign-in in the weeks before the event (spreading volume under 100 per day) and keep a paid fallback ready.
- **Supabase email rate:** raise "emails sent" from 30 per hour to at least 300 per hour for the event window.
- **Shared venue Wi-Fi:** sign-in and verification limits are per IP. Behind one venue NAT, 30 per 5 minutes would block a registration-desk rush. Raise both limits for the event (for example 150 to 300 per 5 minutes), ask the venue whether guests get distinct public IPs, and encourage pre-event sign-in.
- **Bot protection:** before production, enable Supabase CAPTCHA (hCaptcha or Cloudflare Turnstile) for sign-in, pass the token in `signInWithOtp({ options: { captchaToken } })`, and keep per-user intervals. This is not implemented yet.
- Session lifetime, inactivity timeouts and admin step-up rules are reviewed before production (some require a paid Supabase plan).

## Known limitations
- Directory and profile are live since Phase 008; guests and accounts without eligibility (including administrators without a registration) see access states, never data.
- Bundle size grew with supabase-js (about 200 KB gzipped total); code splitting is a later performance task.
- The inert demo-account name string remains in live bundles (no functionality).
- No CAPTCHA yet; no administrator recovery; no self-service email change.
- Real concurrency of two simultaneous claims was reasoned and covered by the conflict path in tests, not reproduced with two live connections.
