# Production readiness (Phase 014, acceptance consolidated in Phase 015A)

## Performance baseline
Measured 2026-12-10 with `scripts/perf-a11y-browser-check.mjs`: live OES build, Chromium, 390×844, cold load with the service worker blocked, gzip as on Cloudflare, Lighthouse-style mobile throttling (150 ms round trip, 1.6 Mbps, 4× CPU slowdown), and a bounded fictional fixture (3 days, 75 sessions, 60 speakers, 250 directory listings, 20 announcements). Supabase responses are local, so real network latency to Supabase adds to these figures.

Bundle (live, OES brand): main JavaScript 771,959 bytes (219,408 gzip), administration chunk 183,899 (52,520 gzip, loaded only under `/admin`), CSS 36,808 (8,268 gzip), Inter Latin font 48 KB. The main chunk is React DOM, React Router and supabase-js (about 80% of source size); application code is about 20%.

| Page | First contentful paint | Largest contentful paint | App transfer | Supabase requests | DOM nodes |
|---|---|---|---|---|---|
| Home | 1.65 s | 2.0 s | 271 KB | 14 | 333 |
| Schedule (75 sessions) | 1.62 s | 2.1 s | 271 KB | 14 | 1,002 |
| Session detail | 1.63 s | 1.9 s | 271 KB | 14 | 222 |
| Speakers (60) | 1.69 s | 2.1 s | 271 KB | 14 | 577 |
| My Agenda (signed in) | 1.65 s | 2.2 s | 271 KB | 20 | 489 |
| Attendees (250, signed in) | 1.62 s | 2.3 s | 271 KB | 23 | 2,432 |
| Administrator sign-in | 2.13 s | 2.2 s | 324 KB | 0 | 38 |

After the first visit, the service worker serves the whole shell from cache, so repeat launches do not download JavaScript.

**Optimization tried and reverted:** loading the signed-in pages (Attendees, profile, My Presentations) as a separate chunk cut the main bundle by 38 KB (9.6 KB gzip) but measured public pages within noise (30 to 90 ms faster) and signed-in pages 200 to 500 ms slower on a cold load (an extra round trip). Not worth the change; kept the single shell. No other optimization was justified by the measurements: all pages paint in under 2.5 s on throttled mobile with the event-sized fixture, and 250 directory listings render without virtualization (2,432 DOM nodes).

**Recommendations for Phase 015:** measure again on the hosted production domain (real Supabase latency, Brotli); keep the 500 kB chunk warning as a signal, not a target.

## Release readiness classification (2026-12-10)
| Area | Classification | Notes |
|---|---|---|
| Attendee features (schedule, sessions, speakers, information, agenda, directory, profile) | Ready for production after Phase 015 steps | Accepted on development across Phases 006 to 013 |
| Installable app and offline use | Ready on Android and iPhone (owner acceptance 2026-12-11, including iPhone offline launch) | PWA.md procedure |
| Branding (installed OES identity) | Ready on development (logo and colors set 2026-12-10); production builds must set `VITE_INSTALL_BRAND=oes` (enforced by the build guard, Phase 015A) | BRANDING.md, RELEASE_CANDIDATE.md |
| Database authorization | Ready (17 suites, 802 assertions on development 2026-12-12, Phase 015A.1) | SECURITY_REVIEW.md |
| Trusted file validation | Ready on development (Edge Function deployed, hosted checks passed 2026-12-10); regression items in the checklist below | STORAGE.md |
| Authentication capacity | **Not ready for opening day on free Resend** (100 emails per day); settings changes needed for the event window | AUTHENTICATION_CAPACITY.md |
| Turnstile | Enabled and enforced on development (2026-12-11); production needs its own widget | AUTHENTICATION_CAPACITY.md |
| Administrator session policy | Ready (8 hours server, 30 minutes interface) | |
| Accessibility | Automated checks clean; **manual screen-reader testing outstanding**; institutional review required | ACCESSIBILITY_REVIEW.md |
| Performance | Ready at event scale (measured locally) | Re-measure on the production domain |
| Backup and recovery | Procedure written and rehearsed locally; **production backups depend on the plan decision** | BACKUP_AND_RECOVERY.md |
| Operations (pause, seasonal plan) | Documented; purchases need approval | INFRASTRUCTURE_OPERATIONS.md |
| Privacy | Inventory written; **retention, privacy notice and processor agreements need decisions** | PRIVACY_DATA_INVENTORY.md |
| Production infrastructure | Not started; Phase 015B with owner approval | PRODUCTION_ACTIVATION_RUNBOOK.md |

Overall (reviewed in Phase 015A, 2026-12-11): **ready for continued demonstration on development; release candidate prepared; not yet ready for production.** Production blockers are listed in COMPLETION_REPORT_PHASE_015A.md section 12 and the decisions in OWNER_DECISIONS.md.

## Outstanding acceptance checklist (Phase 015A consolidation)
Replaces the Phase 014 list of twelve items. Only genuinely outstanding items are listed; earlier procedures are not repeated. Nothing below is marked passed until someone reports a result.

**Already accepted (kept, not repeated):** database suites on development (16 suites, 693 assertions, 2026-12-10); Edge Function deployed, both older files and the OES logo passed the server check (2026-12-10); OES logo and colors set (2026-12-10); Turnstile challenge and enforcement (2026-12-11); Auth settings match (2026-12-11); Android installation and offline (Phase 013, OES identity confirmed 2026-12-11); iPhone installation, sign-in and offline launch (2026-12-11); Phase 013 steps 1 to 16, 19 and 20 including the second-account Speaker badge; Phase 010 and 012 hosted procedures.

**Automated (run by Claude in Phase 015A; results in COMPLETION_REPORT_PHASE_015A.md):** frontend tests, release build check (OES brand, production CSP origin, no development references or fictional content), PWA browser check, administration browser check, development migration history, generated types and advisors, security release review queries.

### A. Owner, one account and one computer or phone (development site)
| # | Check | Pass when |
|---|---|---|
| A1 | **Passed 2026-12-11 (owner):** no CSP errors on the listed pages; header names only the development Supabase origin and Turnstile. **Hosted CSP.** Desktop Chrome, developer tools > Console and Network, on: conference home, Schedule, Account sign-in (with Turnstile), `/admin` after verification, Admin > Files upload | No "Content Security Policy" errors in the Console; the document response headers include `Content-Security-Policy` naming only the development Supabase origin and `challenges.cloudflare.com` |
| A2 | **Passed 2026-12-11 (owner).** **Administrator inactivity.** Leave `/admin` idle 30 minutes with text typed into a form | "Administration locked" dialog appears; entering an authenticator code returns to the same page with the typed text kept |
| A3 | **Passed 2026-12-11 (owner).** **Administrator reauthentication.** Sign in to `/admin` on a browser whose last authenticator verification is more than 8 hours old (for example the next morning) | Administration asks for the authenticator code before showing data; after the code it works normally |
| A4 | **Passed 2026-12-11 (owner):** a ChatGPT-made PDF was refused for its embedded "Content Credentials" attachment (correct); the same file printed to PDF reached "Checked". The renamed-text variant was not run separately (covered by validator tests). **File validation regression.** Files are uploaded from the form that uses them (Admin > Files only lists them). In Admin > Resources, add a **draft** resource and choose a small PDF, save; then edit it and choose a plain text file renamed to `.pdf`, save; delete the draft resource and remove its file afterwards | The PDF shows "Checked" in Files; the renamed file is refused with a reason and never shown |
| A5 | **Passed 2026-12-11 (owner).** **File replacement.** Replace a speaker photo (or sponsor logo) with a new image | The new file is checked before it shows; the attendee page shows the new image after refresh; the old one is no longer shown |
| A6 | **Passed 2026-12-11 (owner).** **Copy speaker information into the profile draft** (Phase 013 steps 17, 18), with the owner's linked account | Fields appear in the profile form; nothing changes on the directory or profile until Save changes; leave without saving (or Cancel) so the owner's profile stays as it is |
| A7 | **Pre-demonstration checklist** (DEMONSTRATION_GUIDE.md section 4) once before the next demonstration | Every line holds |

### B. Needs a second person, account or device
Use only the already approved second development account (the one that passed the Phase 013 Speaker badge check) and fictional content. Do not change the owner's own profile or agenda except where a step says so, and restore it afterwards.
| # | Check | Pass when |
|---|---|---|
| B1 | **Two-account directory and email-consent withdrawal** (COMPLETION_REPORT_PHASE_008.md section 10, steps 1 to 9; account A is the second account, B the owner) | Each step behaves as written; after email sharing is turned off, B no longer sees the email after refresh; after leaving the directory, the detail URL says not available |
| B2 | **Speaker-identification withdrawal** (Phase 013 steps 21, 22) | With the speaker setting off, the other account's Attendees list shows no Speaker badge after refresh; the public speaker page still shows the speaker |
| B3 | **Speaker-account unlinking** (Phase 013 step 23), on the second account's link (link it first if needed; never unlink the owner's real link) | After Remove link, that account loses My Presentations and the speaker section after refresh; the public speaker page is unchanged |
| B4 | **Account isolation on a shared device.** Account A signs in, saves an agenda item, signs out; account B signs in on the same browser | B sees none of A's agenda, profile or directory state; after B signs out, the Account page shows no personal data |
| B5 | **Experienced screen-reader user** (ACCESSIBILITY_REVIEW.md procedures: TalkBack or VoiceOver for attendee pages, NVDA or Narrator for administration) | Findings recorded; any blocking issue fixed before public launch |

## Documentation map
RELEASE_CANDIDATE.md, PRODUCTION_ACTIVATION_RUNBOOK.md, PUBLIC_LAUNCH_CHECKLIST.md, SEASONAL_MAINTENANCE.md, OWNER_DECISIONS.md, SECURITY_REVIEW.md, AUTHENTICATION_CAPACITY.md, ACCESSIBILITY_REVIEW.md, BACKUP_AND_RECOVERY.md, INFRASTRUCTURE_OPERATIONS.md, PRIVACY_DATA_INVENTORY.md, PRODUCTION_DEPLOYMENT.md, BRANDING.md, STORAGE.md, PWA.md, OFFLINE.md, ORGANIZER_GUIDE.md, DEMONSTRATION_GUIDE.md.
