# Authentication capacity and settings (Phase 014)

Planning for the Outdoor Economy Summit 2027: up to 250 attendees over 3 days, about 350 to 500 verification emails on the busiest day, 100 to 150 sign-ins in the busiest hour, up to 250 devices active at once, many of them on one venue Wi-Fi network. Nothing here was load-tested against the hosted project: no mass emails or synthetic Auth accounts were created (spec section 3). Figures are calculations from the published limits below.

## Published limits (checked 2026-12-10)
| Limit | Value | Adjustable | Source |
|---|---|---|---|
| Supabase emails sent (custom SMTP) | 30 per hour project-wide by default | Yes (custom SMTP only) | [Supabase rate limits](https://supabase.com/docs/guides/auth/rate-limits), [production checklist](https://supabase.com/docs/guides/deployment/going-into-prod) |
| Supabase OTP requests (`/auth/v1/otp`) | 360 per hour by default | Yes | same |
| Interval per address (`/otp`) | 60 seconds by default | Yes | same |
| Code verification (`/auth/v1/verify`) | 360 per hour per IP, bursts of 30 | Listed as not adjustable (the dashboard shows a "token verifications" field; confirm there) | same |
| Token refresh (`/auth/v1/token`) | 1,800 per hour per IP, bursts of 30 | Listed as not adjustable (dashboard field exists; confirm) | same |
| MFA challenge and verify | 15 per minute per IP, bursts of 30 | No | same |
| Rate-limit algorithm | Token bucket, capacity 30; excess returns 429 | | same |
| Resend Free | 100 emails per UTC day, 3,000 per month, 10 API requests per second per team | Plan change | [Resend quotas](https://resend.com/docs/knowledge-base/account-quotas-and-limits), [pricing](https://resend.com/pricing) |
| Resend Pro | US$20 per month, 50,000 emails, no daily cap | | [Resend pricing](https://resend.com/pricing) |
| Supabase Free | 50,000 MAU, paused after 1 week of inactivity, no downloadable backups | | [Supabase pricing](https://supabase.com/pricing) |
| Cloudflare Turnstile | Free | | Cloudflare |

The Supabase docs describe the `/otp` limit as project-wide, while the development dashboard values reported in Phase 006 were "30 per 5 minutes per IP". The development dashboard (2026-12-11) labels sign-ups and sign-ins, token verifications and token refreshes as **per IP address**, so plan for the per-IP reading.

## Development values (verified from dashboard screenshots 2026-12-11)
The Supabase MCP connection cannot read Auth configuration; the owner supplied screenshots of Rate Limits and the Email provider on 2026-12-11 and every value matched. Emails sent 25 per hour; sign-ins 30 per 5 minutes; verifications 30 per 5 minutes; token refreshes 150 per 5 minutes; interval per address 60 seconds; OTP length 6; OTP expiry 600 seconds; custom SMTP through Resend (`no-reply@auth.meetcairn.app`), tracking off; TOTP MFA enabled; CAPTCHA (Turnstile) on since 2026-12-11; IP address forwarding off; secure email change on.

**Development status (2026-12-11):** Turnstile widget "OES Development" (hostname `development.oes-dev.pages.dev`, Managed) created; site key set in the Pages Preview environment; the challenge shows and passes on the development site. Supabase CAPTCHA enforcement (Turnstile, secret key in Supabase) enabled by the owner 2026-12-11; sign-in verified working afterwards.


## Calculations
- **Emails per day.** 250 first sign-ins plus about 30% resends and new-device sign-ins gives 325; adding a margin for people who use several devices gives 350 to 500 on opening day. Resend Free stops at 100 per UTC day (5 PM Pacific during daylight time), so **Resend Free cannot carry opening day**, whatever the Supabase settings. Spreading sign-ins over the two weeks before the event (about 20 per day) fits the free cap only if most people sign in early, which cannot be guaranteed.
- **Emails per hour.** 150 sign-ins in the busiest hour × 1.3 (resends) = 195 emails. The default 30 per hour would block after the first 30 people. Recommended: **300 per hour** during the event window (about 1.5× peak), 0.08 emails per second, far below Resend's 10 requests per second.
- **OTP requests.** 195 per peak hour is below 360 per hour. If the limit is per IP and the venue uses one public address, a registration-desk rush (60 people in 10 minutes) needs about 78 requests in 10 minutes against 60 allowed (30 per 5 minutes). Recommended: **150 per 5 minutes** during the event.
- **Verifications.** One or two attempts per sign-in gives 150 to 300 per peak hour from one address, at or near 360 per hour with bursts of 30. Recommended, if adjustable: **150 per 5 minutes**. Otherwise pre-event sign-in is the mitigation.
- **Token refresh.** Access tokens last 1 hour, so 250 active devices refresh about 250 times per hour, plus app reopenings: about 500 per hour from one address, within 1,800 per hour. Keep at least the default.
- **MFA.** Only a few administrators; 15 per minute is ample.
- **Monthly active users.** 250 attendees plus staff is far below 50,000.

## Shared venue Wi-Fi
Per-IP limits apply to everyone behind the venue NAT. Mitigations, in order: encourage sign-in before arrival (the email invitation and the app's own copy); raise the adjustable limits for the event window; ask the venue whether guests get distinct public addresses; and tell people who are blocked to try mobile data. The app distinguishes the per-network limit from the email limits, so attendees get an actionable message.

Supabase's IP forwarding (`Sb-Forwarded-For`) requires a server holding a secret key in front of Auth. This app signs in directly from the browser, so forwarding is neither needed nor used; enabling it without such a server would let clients choose their own rate-limit identity.

## CAPTCHA (Cloudflare Turnstile)
Implemented in the frontend in Phase 014 (`src/auth/CaptchaChallenge.tsx`). Shared-network sign-in makes CAPTCHA more important, because per-IP limits are loose for a legitimate crowd.
- Enabled only when `VITE_TURNSTILE_SITE_KEY` is set at build time; the token is single-use, passed to `signInWithOtp({ options: { captchaToken } })` and verified by Supabase Auth on the server. The secret key exists only in the Supabase dashboard.
- States: loading, waiting, ready, expired (auto-renewed), failed (retry button), blocked (script could not load). Send and resend are disabled without a valid token, which also prevents duplicate submission.
- Code verification (`verifyOtp`) does not need a token.

**Enablement order (owner, development first):**
1. Cloudflare dashboard > Turnstile > Add widget: name "OES development", hostname `development.oes-dev.pages.dev` (production later gets its own widget), mode Managed. Keep the secret key private.
2. Cloudflare Pages `oes-dev` > Settings > Environment variables > **Preview** (not Production: the `development` branch builds as a preview): add `VITE_TURNSTILE_SITE_KEY` (the public site key). Redeploy `development`.
3. Check on the hosted site that the challenge appears and the send button enables. Codes still work because enforcement is still off.
4. Supabase dashboard (development) > Authentication > Bot and Abuse Protection (Attack Protection): enable CAPTCHA protection, provider Turnstile, paste the **secret** key. Save.
5. Sign in again: it must still work. Then test a failure (block `challenges.cloudflare.com` in browser developer tools): sending must stay disabled with the blocked message.
Do not do step 4 before step 3 passes: enforcement without the site key blocks every sign-in.

## Settings inventory and proposed production values
| Setting | Development | Production proposal | Notes |
|---|---|---|---|
| Email provider, OTP | On | On | Magic link template shows the code only |
| OTP length | 6 | 6 | |
| OTP expiry | 600 s | 600 s | Template says 10 minutes |
| Interval per address | 60 s | 60 s | App shows a 60 s countdown |
| Emails sent per hour | 25 | 300 for the event window, 30 to 60 otherwise | Custom SMTP required |
| Sign-ins / OTP | 30 per 5 min | 150 per 5 min during event | |
| Verifications | 30 per 5 min | 150 per 5 min during event | If adjustable |
| Token refreshes | 150 per 5 min | At least 150 per 5 min | |
| Custom SMTP | Resend, `auth.meetcairn.app` | Same domain; Resend Pro for the event month (owner purchase decision) | Free plan is insufficient on opening day |
| MFA (TOTP) | Enabled | Enabled; other factors off | |
| CAPTCHA | Turnstile on, enforced (widget "OES Development", 2026-12-11) | Turnstile on (separate production widget) | Enforce only after the deployed frontend shows the challenge |
| Site URL / redirect URLs | Development site | `https://meetcairn.app` only | Codes do not use links, keep the list minimal |
| Session time-box / inactivity timeout | Not available (Free) | Not used | See below |
| Leaked-password protection, password sign-in | Off (Pro plan only) | On if Pro (harmless) | No passwords; the advisor WARN is accepted on Free |
| Account recovery | None | Manual, documented in ORGANIZER_GUIDE | |

## Administrator session policy
- **Server-enforced:** administrator database operations require aal2 with an authenticator verification less than 8 hours old (`private.has_mfa`, migration `20261210190000`). An older verification is refused even with a valid session.
- **Interface only:** administration locks after 30 minutes without activity on that device and asks for a current authenticator code (`src/admin/AdminSessionGuard.tsx`). It hides the page and keeps unsaved input. It protects an unattended screen, not a stolen token.
- **Not used:** Supabase session time-box and inactivity timeout (paid plans) apply to every user in the project, including attendees who need to stay signed in for three days. A server-side 30-minute administrator inactivity limit would need per-request activity tracking, which is a Phase 015 decision. Requirement if adopted: record last administrator activity in the database and refuse administrator RPCs after 30 minutes without it.

## Error copy (src/auth/authErrors.ts, authCopy.ts, SignInFlow.tsx)
| Situation | Message |
|---|---|
| Invalid or expired code | "That verification code is invalid or has expired. Please try again or request a new code." |
| Missing or malformed email | Field validation before any request |
| Wrong address | "Change email address" returns to the first step |
| Not matched to a registration | "We couldn't match your conference registration." (browsing continues) |
| Revoked access | Same as unmatched, so nothing is disclosed |
| Too many emails (per address or project) | "Too many verification emails have been sent recently. Please wait a few minutes... If a code already arrived, you can still use it." plus a 60 s countdown |
| Too many requests from this network | "Too many sign-in requests have come from this network. Please wait a few minutes and try again, or switch to mobile data." |
| Security check failed or expired | "The security check didn't succeed or has expired. Complete it again, then try once more." Retry button; a separate message when the check cannot load |
| Backend unavailable | "Conference services are temporarily unavailable. Please try again shortly." |
| Offline | "You're offline. Connect to the internet to sign in." |
| Administrator verification expired | Lock dialog: "Verify again to continue" |
