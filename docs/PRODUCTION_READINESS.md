# Production readiness (Phase 014)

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
| Installable app and offline use | Ready on Android and iPhone (owner acceptance 2026-12-11; iPhone offline steps not reported separately) | PWA.md procedure |
| Branding (installed OES identity) | Ready on development; owner to upload the logo and set colors in Settings | BRANDING.md |
| Database authorization | Ready, pending owner application of `20261210190000` and `ALL_SUITES.sql` on development | SECURITY_REVIEW.md |
| Trusted file validation | Implemented and tested locally; **pending Edge Function deployment** and hosted test | STORAGE.md |
| Authentication capacity | **Not ready for opening day on free Resend** (100 emails per day); settings changes needed for the event window | AUTHENTICATION_CAPACITY.md |
| Turnstile | Implemented; off until the owner creates the widget and enables enforcement | AUTHENTICATION_CAPACITY.md |
| Administrator session policy | Ready (8 hours server, 30 minutes interface) | |
| Accessibility | Automated checks clean; **manual screen-reader testing outstanding**; institutional review required | ACCESSIBILITY_REVIEW.md |
| Performance | Ready at event scale (measured locally) | Re-measure on the production domain |
| Backup and recovery | Procedure written and rehearsed locally; **production backups depend on the plan decision** | BACKUP_AND_RECOVERY.md |
| Operations (pause, seasonal plan) | Documented; purchases need approval | INFRASTRUCTURE_OPERATIONS.md |
| Privacy | Inventory written; **retention, privacy notice and processor agreements need decisions** | PRIVACY_DATA_INVENTORY.md |
| Production infrastructure | Not started (Phase 015) | PRODUCTION_DEPLOYMENT.md |

Overall: **ready for continued demonstration on development; not yet ready for production.** Blocking items before real attendees: Phase 015 production provisioning, institutional reviews, email plan for opening day, screen-reader acceptance, retention decisions.

## Remaining hosted acceptance tests (development site, owner)
1. Apply the migration and run `ALL_SUITES.sql` (expected 16 rows, 693 assertions, failed 0).
2. Deploy the Edge Function; upload a new speaker photo and a PDF: both reach "Checked"; upload a renamed text file as `.pdf`: refused with a reason.
3. Admin > Files: "Check file" on the two older files; both should pass.
4. Upload the OES logo (`phase-014/branding/oes-logo-full-1200.png`) in Settings and set the recommended colors; check the attendee home page.
5. Browser developer tools on attendee, sign-in, administration and upload pages: no Content Security Policy errors; response headers match SECURITY_REVIEW.md.
6. Administrator: leave administration idle 30 minutes: lock appears; enter the code: same page, input kept.
7. Turnstile (after the owner creates the widget): challenge appears, code request works, then enable enforcement and repeat.
8. Android: installed app updates to the OES name and icon (or reinstall); offline steps.
9. iPhone: install and sign-in passed 2026-12-11; offline launch (PWA.md iPhone steps 6 and 7) still to confirm.
10. Screen readers: ACCESSIBILITY_REVIEW.md procedures (at least TalkBack or VoiceOver, plus NVDA or Narrator for administration).
11. Phase 013 steps not separately reported: 17, 18 (copy to draft, nothing saved until Save changes), 21 to 23 (speaker setting off, public page, unlink).
12. Pre-demonstration checklist (DEMONSTRATION_GUIDE.md section 4) once before the next demonstration.

## Documentation map
SECURITY_REVIEW.md, AUTHENTICATION_CAPACITY.md, ACCESSIBILITY_REVIEW.md, BACKUP_AND_RECOVERY.md, INFRASTRUCTURE_OPERATIONS.md, PRIVACY_DATA_INVENTORY.md, PRODUCTION_DEPLOYMENT.md, BRANDING.md, STORAGE.md, PWA.md, OFFLINE.md, ORGANIZER_GUIDE.md, DEMONSTRATION_GUIDE.md.
