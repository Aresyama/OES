# Completion Report: Phase 013, Installable PWA, Offline Functionality and Speaker-Attendee Identity Linking

Date: 2026-12-10. Branch `development`. Supabase development project `njrhqkhmeipbuqptesyx` only.

Status: implemented and verified by automated frontend tests (439), all 15 database suites on the development project (645 assertions), advisors, and a real-browser check in Chromium (105 checks). Deployed to the protected development site (section 18, Cloudflare Pages check passed). Owner acceptance on an Android device on 2026-12-10 passed installation, offline and speaker-link steps (section 19); iPhone not reported.

## 1. Implementation summary
- **Installable app**: MeetCairn web app manifest, icons, a narrowly scoped custom service worker, an Install the conference app page with the browser prompt where available and platform steps otherwise, and a non-forcing update banner.
- **Offline public information**: attendees save a validated snapshot of the published conference (no private data, no file URLs) and browse it without a connection, with a persistent "You're offline" notice and reconnection; private features show online-required states.
- **Speaker-attendee linking**: organizers link a speaker record to a verified eligible attendee in the speaker editor; linked attendees get My Presentations, a speaker section in My profile with copy-to-draft, and an optional, separate directory speaker badge.
- Documentation: PWA.md, OFFLINE.md, SPEAKER_IDENTITY.md (new); DEMONSTRATION_GUIDE, ORGANIZER_GUIDE, ADMINISTRATION, CONFERENCE_LIFECYCLE, DEVELOPMENT_STATUS, ARCHITECTURE, DATABASE_SCHEMA, SECURITY_MODEL, DECISIONS (110–117) updated.

## 2. Completed workstreams
| Stage | Content | Checkpoint |
|---|---|---|
| A | Manifest, icons, service worker plugin, install page, update banner | `f333156`, `7883332` |
| B | Snapshots, offline provider and loader, offline notice, online-required routes, reconnect | `7883332` |
| C | Migration and suite 15, admin linking, My Presentations, speaker section, directory badge | `8b98876`, `7883332` |
| D | Tests, browser check script and fixes, documentation, this report | `2f17d87` and the final commit |

## 3. Existing functionality reused
Conference routes and `conferencePath`, `ConferenceDataProvider` / `useContentSnapshot` refresh (60 s polling, generation counter, stale banner), the live data source and mappers (now with `signAssets: false` for snapshots), `LiveDataError`, `UnsavedChangesGuard` and admin form busy states, `EntityManager` (new `editorExtra` slot), `ConfirmDialog`, `Dialog`, `Checkbox`, `EmptyState`, `SessionCard`, `dayLabel`, the attendee directory projection and its consent triggers, `private.user_is_eligible`, `private.is_conference_admin` (aal2), the definer-in-`private` / invoker-wrapper pattern, error HINTs, audit triggers, the SQL bundler and the admin browser-check pattern.

## 4. PWA manifest and installation behavior
- `id` and `start_url` `/` (redirects to the configured conference, so no permanent 2027 start), `scope` `/`, `display: standalone`, name and short name MeetCairn, description, theme and background colors from the existing design tokens. The installed app is the MeetCairn platform; conference name, colors and uploaded logo stay inside the app (DECISIONS 111). One registration for all conferences.
- Icons: existing provisional artwork at 192, 512, maskable 512, SVG and 180 px Apple touch icon. The official OES logo was not recreated. Replacement procedure and the difference between packaged icons and the uploaded conference logo: PWA.md.
- Install page (More > Install the conference app): uses `beforeinstallprompt` only when the browser fires it (captured once, never re-prompted automatically); otherwise concise steps for iPhone/iPad Safari, other iOS browsers, Android, desktop Chrome/Edge and Mac Safari, written from Apple's and Google's current help pages; other platforms under a disclosure. In standalone mode the page and More say the installed app is in use. No dismissal tracking.
- Installed apps on iOS have separate storage: Cloudflare Access and MeetCairn sign-in are required again, and offline information must be saved again (stated on the page and in PWA.md).

## 5. Service-worker architecture
`pwa/service-worker.js` template, emitted as `dist/sw.js` by `pwa/serviceWorkerPlugin.ts` after Vite's HTML plugin, with an explicit list: the HTML entry (cached as `/`, since Cloudflare Pages redirects `/index.html`), this build's hashed JS, CSS and font files, manifest and icons (DECISIONS 110). Install fetches with `redirect: 'error'` and rejects non-OK, redirected, opaque or HTML-for-asset responses, so a Cloudflare Access sign-in page can never be cached. Activate removes older `conferenceapp-shell-*` caches. Fetch ignores non-GET and cross-origin requests (all Supabase Auth, REST, RPC, Storage), uses network-first navigation with the cached shell only when the request throws, and serves precached build files from cache. No runtime cache writes. `sw.js` is `no-cache` and registered with `updateViaCache: 'none'`. Rollback: build with `VITE_SERVICE_WORKER=off` (self-removing worker).

Defect found by the real-browser check and fixed: the first build ran the plugin before Vite added `index.html`, so the offline shell was missing; the plugin now runs in the post phase and a test asserts this. Review before deployment also changed the HTML entry's cache key to `/`: Cloudflare Pages answers `/index.html` with a redirect, which the worker correctly refuses, so precaching it would have failed every install on the hosted site.

## 6. Offline snapshot architecture
`src/offline/`: snapshot format 1 with mode, conference id, slug, `savedAt`, conference configuration and content (days, session types, tracks, venues, rooms, speakers, sessions, session speakers, announcements, resources, sponsors, information). Built from a separate anonymous Supabase client (no session, no persistence), so RLS returns only published rows even for administrators; assets are not signed and every file URL is removed. Size cap 2 MB. Stored in IndexedDB `conferenceapp:offline:<mode>` (one record per slug, one transaction), re-read and validated before success is announced. Restore validates shape, mode, slug, conference id, per-record conference ids and all relationships; invalid records are deleted; snapshots older than 7 days (configurable, `src/offline/policy.ts`) or dated in the future are not shown. Saved on request; refreshed automatically after an online load when older than 10 minutes. A failed or partial load never replaces a saved copy.

## 7. Offline privacy and authorization safeguards
- Never stored: directory, profiles, agendas, speaker links, My Presentations account data, registrations, admin data, auth requests or responses, codes, MFA data, signed URLs, raw API responses. Verified in unit tests and by inspecting IndexedDB, localStorage and Cache Storage in Chromium after signed-in browsing.
- Saved data is used only after a network failure (`status 0`); authorization errors, server errors and "not found" never fall back (DECISIONS 113). A successful response showing the conference is no longer public deletes the snapshot.
- My Agenda, Attendees, attendee details, My profile and My Presentations show "This needs an internet connection" while on saved data; admin and Your conference data show an offline notice. Agenda buttons are hidden while offline; there are no offline writes or queues. Directory privacy behavior (hide on failed refresh) is unchanged.
- On reconnect the app re-checks conference, content and eligibility (new `online` re-check in `ConferenceAccessProvider`); a failed access check now offers Retry that re-checks access.
- Offline launch cannot establish Cloudflare Access authorization; the development site stays behind Access.

## 8. Application update behavior
Checks hourly and on return to the app. "An updated version of the conference app is available." with Update now / Later. Update now is refused while profile drafts, admin forms, uploads or the import wizard are in progress ("Save or discard your changes first"), then activates the waiting worker and reloads once. Old caches are removed on activation. A failed lazy chunk after a deployment reloads once. Recovery guidance: PWA.md.

## 9. Speaker-account association schema
`public.speaker_accounts` (conference_id, speaker_id, user_id, directory_disclosure, disclosure_consent_at, created_at, created_by): PK `(conference_id, speaker_id)`, unique `(user_id, conference_id)`, composite FK to speakers (cascade), RLS enabled, no client privileges. `attendee_directory.speaker_id` (trigger-maintained, FK set null). Six functions (SPEAKER_IDENTITY.md), audit `speaker.account_linked` / `speaker.account_unlinked` with empty metadata.

## 10. Administrative linking workflow
Speaker editor > Linked attendee account: search eligible verified attendees by registration name or email (2+ characters), choose one, confirm in a dialog that names both, then the link appears with an eligibility badge. Remove link needs confirmation and fails safely if the link changed meanwhile. To change a link, remove it first (no transfer). Candidates already linked to another speaker are shown but cannot be chosen. No automatic matching; no profile data shown.

## 11. My Presentations
More > My Presentations (linked accounts only) and from My profile. Published sessions of the linked speaker by day with time, type, venue and room, speakers, Scheduled / Rescheduled / Canceled status and links to session details (where published special instructions are shown), through the existing schedule data and refresh. States: guest, checking, error, not linked, speaker not published, no sessions. Never adds to the agenda; independent of the directory.

## 12. Profile-copy behavior
"Use speaker information in my attendee profile" opens a field selection (first and last name, organization, title, biography, website, LinkedIn) with values fitted to profile limits. Fields that would replace what the attendee entered start unselected and say so. Copied values go into the unsaved draft only; nothing is written until Save changes. No ongoing synchronization in either direction; no photo, email or consent is copied.

## 13. Speaker directory consent
"Show that I'm a speaker in the attendee directory" with the required supporting text. Off by default; enabled only for an eligible linked attendee who is listed in the directory and whose speaker profile is published (enforced in the database). Shows a Speaker badge in the directory and, on the detail page, View speaker profile and presentations. Never shares the contact email; withdrawable at any time; not audited.

## 14. Revocation and lifecycle isolation
Withdrawing directory participation, deleting the profile, registrant or membership revocation all reset speaker identification; reinstatement restores linked access but not the consent. Unlinking removes linked features and the badge; neither profile is deleted. Unpublishing the speaker hides the badge until republished. Directory closure hides everything. `create_next_conference` copies no speakers and no associations (asserted in suite 15).

## 15. Database migrations
`20261210010000_phase013_speaker_accounts.sql`, applied on dev by the owner in the SQL Editor with `phase-013/APPLY_PHASE_013_MIGRATION.sql` (recorded version matches the filename). Types regenerated from dev with the Supabase tool. Advisors after the migration: security `rls_enabled_no_policy` INFO for `speaker_accounts` (intentional: functions only) and the existing leaked-password-protection WARN; performance unused-index INFO only.

## 16. Automated frontend and database test results
- `npm run check`: 29 files, **439 tests passed** (Phase 012: 391). New: `src/pwa/pwa.test.ts` (16: manifest, icon sizes, HTML metadata, precache list and post-phase plugin, worker rules, rollback worker, platform detection, standalone detection, update blocked by unsaved work), `src/offline/snapshot.test.ts` (6), `src/app/liveOffline.test.tsx` (12: anonymous client, no private data or signed URLs, failed save keeps the old copy, remove, offline cold launch, no snapshot, expired and corrupt snapshots, announcement expiry against the current time, online-required pages, reconnect, eligibility re-check, unpublished-conference removal), `src/app/liveSpeaker.test.tsx` (10: My Presentations including canceled sessions and unlinked/unpublished states, More entry, copy to draft with no writes, disclosure RPC, directory badge, admin search, link and unlink with confirmations).
- Database: suites 01–15, **645 assertions**, pass on local PostgreSQL 16 and on dev (owner ran `phase-013/db-tests/ALL_SUITES.sql` in the SQL Editor, including suite 05). Per suite: 01 29, 02 20, 03 16, 04 28, 05 38, 06 26, 07 45, 08 9, 09 38, 10 27, 11 54, 12 51, 13 67, 14 98, 15 99. Suite 15 covers the speaker checklist in spec 32 (aal2 linking; guest, attendee, aal1 and other-conference denial; eligibility; duplicates; unlink; no escalation or disclosure; consent, withdrawal, revocation and reinstatement; profile deletion; directory closure; rollover exclusion).
- Not automated: conference switching while offline was covered by snapshot keying and validation tests rather than an end-to-end switch; account switching is covered by the existing provider tests.

## 17. Actual browser offline and cache-inspection results
`scripts/pwa-browser-check.mjs` (output: `docs/reports/PHASE_013_BROWSER_CHECK.txt`), headless Chromium, local live build served with the Cloudflare Pages `/index.html` redirect, every Supabase request intercepted with fictional data (the container's network also blocks the real project), phone 390 × 844 and desktop 1280 × 900: **105 of 105 checks passed**.
- Manifest parsed by Chromium with no errors; no installability errors; service worker controls the page with scope `/`.
- Cache Storage: exactly one `conferenceapp-shell-<id>` cache with 18 same-origin build files; unchanged after signed-in browsing of profile, attendees, My Agenda and My Presentations (no Supabase or private responses).
- IndexedDB: one snapshot keyed `oes2027` holding the schedule and none of the private email, other attendees, names from profiles, `token=`, signed paths, `storage/v1`, access tokens or account ids. localStorage holds only the Supabase session key.
- Offline (`context.setOffline(true)`, new page): schedule, session, speaker, announcements, information and venues render from saved data with the offline notice and saved time; no agenda buttons; My Agenda, Attendees, My profile and My Presentations require a connection and show no private data; a reconnect attempt while offline keeps the saved view; going online returns to live data; after removing the copy, offline launch shows the "isn't available offline yet" message.
- Update: changing `sw.js` shows the update banner; Update now reloads into the new version and the old cache is replaced.
- Standalone: Chromium cannot emulate `display-mode` through CDP; the standalone state was checked with a simulated media query (install page and More).
- axe (WCAG 2.2 AA rules): no violations on all checked screens; no horizontal overflow. This is browser emulation, not a physical device.

## 18. Hosted development deployment status
Pushed to `development` at `37e9dbf` (2026-12-10); the GitHub check "Cloudflare Pages" for project `oes-dev` completed with success. This documentation commit deploys the same way. The hosted site could not be opened from the build container (its network does not allow the host), so the hosted service worker, installation and offline behavior are verified only by the owner's acceptance in section 19. Cloudflare Access unchanged; no production settings touched.

## 19. Physical-device and owner acceptance instructions
Use the protected site https://development.oes-dev.pages.dev and fictional data only.

PWA (one iPhone or Android device):
1. Open the site in Safari (iPhone) or Chrome (Android) and sign in through Cloudflare Access.
2. More > Install the conference app; follow the steps shown (iPhone: Share > Add to Home Screen > Add; Android: Install app or menu > Add to home screen).
3. Open the installed app from the home screen.
4. Complete the Access and MeetCairn sign-ins inside the installed app (iPhone keeps them separate from Safari).
5. Check navigation, the schedule and a session.
6. More > Save conference information for offline use > Save for offline use; confirm "Ready offline" and the time.
7. Turn off Wi-Fi and cellular data.
8. Close the app completely and reopen it.
9. Browse the schedule, sessions, speakers and venues.
10. Confirm the "You're offline" notice with the saved date and time.
11. Open Attendees: it must say it needs an internet connection and show nobody.
12. Turn connectivity back on; the notice disappears (or choose Try to reconnect).

Speaker association (needs your approval of which accounts to use):
13. Admin > Speakers: choose or create a fictional speaker and publish them with a published session.
14. Linked attendee account > search > Link an approved eligible development account > confirm.
15. In the attendee app with that account: More > My Presentations.
16. Confirm the assigned published session appears with its status.
17. My profile > Use speaker information in my attendee profile > choose fields > Copy selected.
18. Confirm nothing is saved or published until Save changes.
19. Join the directory, then turn on "Show that I'm a speaker in the attendee directory".
20. With a second eligible account (when approved): Attendees shows the Speaker badge and links to the speaker profile.
21. Turn the speaker setting off; the badge disappears.
22. The public speaker page still shows the speaker.
23. Admin > speaker > Remove link > confirm; My Presentations and the speaker section disappear for that account.

### Owner acceptance (2026-12-10)
On Android Chrome the first install attempt failed ("This app cannot be installed") because the manifest was fetched without the Cloudflare Access cookie; fixed in `7b802d8` (`crossorigin="use-credentials"`). After the fix the owner reported: installation worked; all online and offline steps (1–12) worked as intended; linking his own account to a speaker worked; the speaker badge was visible from a second eligible account (which also covers the carried-forward two-account directory test). Steps 17, 18 and 21–23 (copy to draft, withdraw, unlink) were not reported separately. iPhone installation not reported.

## 20. Demonstration readiness
`oes2027` content, imports, admin access, agendas and directory protections are unchanged; no data was changed on dev in this phase other than the migration. DEMONSTRATION_GUIDE.md has new steps for installing, offline use, reconnecting and speaker linking. At the time of writing the owner's account was not linked to any speaker and no second eligible account was approved; **reconciled in Phase 014 with section 19:** during acceptance the owner linked his own development account to a speaker and used a second eligible development account to see the Speaker badge, so both now exist on development.

## 21. Deviations and remaining limitations
- Custom service worker instead of a PWA library (DECISIONS 110).
- Offline information is saved on request (plus automatic refresh of an existing copy), not automatically on first visit, so nothing is stored without the attendee's choice.
- Offline snapshots are not removed at sign-out: they contain only public information (OFFLINE.md, shared devices).
- While offline, supabase-js retries each failed request with backoff, so "Reconnecting" can show for several seconds per attempt; the saved view stays usable meanwhile.
- Sign-in while offline is not specially handled; it fails with the existing network error message.
- Publication changes and revocations reach a disconnected device only when it reconnects.
- Physical-device testing (reconciled in Phase 014 with section 19): Android installation, online and offline steps 1–12, speaker linking and the Speaker badge from a second account passed in owner acceptance. iPhone was not tested; steps 17, 18 and 21–23 were not reported separately. Standalone mode was otherwise simulated in Chromium.
- Carried forward unchanged: server-side file-content validation, malware scanning, signed URL lifetime, simultaneous import commit and membership-claim testing, manual screen-reader testing, performance optimization, production auth capacity, shared Wi-Fi auth limits, CAPTCHA, admin session policy, production privacy and retention approval, official OES artwork, confirmed DSE status mappings, final two-account privacy acceptance (the two-account Speaker badge check passed in owner acceptance; see section 19).

## 22. Recommendations for Phase 014
Physical iOS and Android acceptance of installation and offline launch; decide whether offline saving should be offered automatically after the first visit; screen-reader pass of the offline and speaker flows; production Content Security Policy review including the worker; enable leaked-password protection when the plan allows; keep the carried-forward items above in the hardening scope.

## 23. Production infrastructure
Production Supabase `azmszfrkufuforbgnpjn` was not connected, read or modified. No production deployment was enabled, `main` was not pushed or merged, Cloudflare Access was not changed, no new cloud project or paid service was created, and no real attendee information was used.
