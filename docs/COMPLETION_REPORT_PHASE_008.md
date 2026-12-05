# Completion Report: Phase 008, Live Attendee Directory and Profiles

Date: 2026-12-05. Branch `development`. Supabase development project `njrhqkhmeipbuqptesyx` only.

## 1. Implementation summary
- **My Profile (live):** eligible attendees can create, edit, save and remove a conference profile stored in `attendee_profiles`. Profiles are optional and private by default.
- **Consent:** directory participation and contact-email sharing are two separate, explicit controls, both off by default, both changed only through dedicated actions (never through "Save changes"). Publishing first shows which fields become visible and a preview.
- **Attendee directory (live):** eligible attendees, with or without their own profile, can browse, search and filter the opt-in directory and open attendee details. Guests, unmatched accounts and administrators without a registration see access states, never data.
- **Onboarding:** after membership verification, attendees without a profile see an optional invitation ("Make the most of your conference.") with Set up my profile, Explore the schedule and Not now.
- **Revocation:** accounts that lose eligibility can still see their own profile, withdraw directory consent and delete the profile, but cannot edit, publish or browse.
- **Database:** one integrity migration (section 7) and a new authorization suite (09).

## 2. Existing functionality reused
- `ProfileContext` and `useOwnProfile()` (extended interface, same hook), `ConferenceDataSource.listDirectory` (implemented for Supabase, plus `getDirectoryProfile`), `ConferenceProviders`, `ConferenceAccessProvider` (membership RPC and re-check), `LiveAuthProvider`, `LiveAccountProvider` (post-verification dialog extended for onboarding).
- Pages extended, not replaced: `AttendeesPage`, `AttendeeDetailPage`, `ProfilePage`; `AttendeeProfileView` now uses the safe `ExternalLink` component and validates the shared email.
- UI components (`Checkbox`, `Dialog`, `TextInput`, `TextArea`, `SearchInput`, `Select`, `Avatar` with initials, `Alert`, states), `searchProfiles`/`sortProfilesAlphabetically`, generated database types, `withdraw_directory_consent` RPC, the Phase 004 projection and policies.
- Prototype mode keeps its fictional demo profile and directory through the same interfaces.

## 3. Profile and directory data-access architecture
| Piece | File | Role |
|---|---|---|
| Own profile (live) | `src/profile/useLiveProfile.ts`, `LiveProfileProvider.tsx` | Selects approved own columns; insert, update (changed fields only), delete; consent updates; withdrawal through the RPC. Publishable key and the person's session only. |
| Field rules | `src/profile/profileFields.ts` | Draft model, normalization, validation and limits, changed-field diff, visible-field list. |
| Directory | `src/directory/DirectoryProvider.tsx` | Shared by both modes over `ConferenceDataSource`. |
| Live reads | `src/data/supabaseDataSource.ts` | `listDirectory` and `getDirectoryProfile`: projection with explicit `DIRECTORY_COLUMNS` (no `user_id`, `photo_url`, timestamps) plus `verify_conference_membership` in parallel. Malformed ids return "not available" without a query. |
| Interests | `src/content/profileInterests.ts` | OES suggestions keyed by conference slug. |
| Gates | `src/config/features.ts` | `agendaConnected`, `directoryConnected`, `profilesConnected` (all on). |

Profile status values: `guest`, `checking`, `ready` (eligible), `restricted` (signed in, not eligible: cleanup only), `error` (never shown as "no profile").
Directory status values: `guest`, `checking`, `ineligible`, `revoked` (access ended this session), `ready`, `error` (never shown as empty).

Live mode provider order: `ConferenceAccessProvider` > `LiveProfileProvider` (with `DirectoryProvider`) > `LiveAccountProvider` > `LiveAgendaProvider`. Nothing private is written to browser storage, service workers or the public-content snapshot; prototype storage is never read in live mode and prototype profiles are never transferred.

## 4. Onboarding and profile-editing behavior
- **Onboarding:** shown in the existing verification dialog only right after sign-in and only when the attendee has no profile; it never blocks My Agenda. "Not now" closes it; it is not stored, so it appears again only at a later sign-in.
- **Form:** labelled fields with required markers (first and last name), biography counter (500), interest editor (17 OES suggestions as toggle buttons, custom interests, whitespace normalized, case-insensitive duplicates rejected, up to 10 of 40 characters), website (http/https), LinkedIn (linkedin.com only), separate contact email (never prefilled from the sign-in email).
- **Saving:** the form is a draft until "Save changes" ("Create profile" for a new one). An unsaved-changes notice, Discard changes and a browser leave warning appear while dirty. Saving shows "Saving…", disables the button and ignores repeated submits. "Your profile has been updated." appears only after the server returns the saved row. On failure, "We couldn't save your changes. Please try again." appears and the entered values stay.
- **No stale overwrites:** only fields changed since the form was opened are sent, consent columns are never part of a save, and responses for an earlier account or conference are discarded (the editor remounts on any switch).

## 5. Consent and privacy implementation
- **Directory consent** ("Include my profile in the attendee directory", spec wording): disabled until a valid profile is saved and while there are unsaved changes. Turning it on opens a confirmation dialog listing the visible fields with a preview (email excluded); the checkbox and the status line ("Your profile is private." / "Your profile is visible to verified conference attendees.") change only after the database confirms. Turning it off calls `withdraw_directory_consent`, which also clears email sharing.
- **Email consent** ("Share my contact email with other verified attendees", spec wording): available only while listed and with a saved contact email; separate update; withdrawal removes the email from the projection immediately.
- **Database guarantee (new):** email sharing is forced off whenever directory participation is off or the email is cleared, so rejoining never restores it, by any client.
- **Directory views:** approved projection fields only; initials avatars, no photos; links through `ExternalLink` (`noopener noreferrer`, http/https only); unavailable, withdrawn, revoked, unknown and malformed ids all show the same "Profile not available" message.
- **Refresh:** on entering a directory page, every 60 s while open and visible, on return to the tab, on reconnect, after the viewer's own consent or published-profile change, and on Refresh. Requests never overlap; late responses are discarded. After a failed refresh, earlier results stay visible with a warning for at most 5 minutes, then are removed. Results are cleared immediately on sign-out, account switch, conference switch, lost or uncertain eligibility, or a database denial. Detail routes always revalidate the listing when opened. No Realtime.

## 6. Eligibility and revocation behavior
- Guests and signed-in accounts without a verified registration, including MFA-verified administrators, get no directory request at all and see an access state.
- Every directory load re-confirms eligibility with `verify_conference_membership`, so a revoked viewer sees "Directory access is no longer available" instead of an empty list, and the app re-checks access.
- Revoked owners (`restricted`): read-only form, "Include my profile…" can only be turned off (RPC), email sharing locked, "Remove my profile" available. A refused update (no row returned) is reported as a failed save and triggers an access re-check. Membership and registration are never modified by the client.
- No additional privileged operation was needed for cleanup.

## 7. Database changes
- **Review result:** owner-only private profiles, select-only projection with column grants (no `user_id`), conference-scoped and two-sided eligibility, default-off consent, trigger-maintained projection in the same transaction, immutable ownership and conference ids, admin isolation and the withdrawal RPC all behaved as required. One gap: an ordinary update setting `directory_opt_in = false` left `show_public_email` true, so rejoining would silently restore email sharing.
- **Migration `20261205203052_email_consent_requires_directory.sql`:** replaces `private.maintain_directory_consent()` (same trigger) so `show_public_email` is false unless `directory_opt_in` is true and `public_email` is set. Applied to the development project only; the local filename matches the recorded version; no data changed (the project had no profiles). Generated types unchanged (function body only).
- **Not changed (recommendation):** clients can still write `photo_url`, which the projection copies. The app never reads or renders it.

## 8. Automated frontend and database test results
**`npm run check`:** typecheck pass, lint 0 warnings, **20 files, 304 tests pass** (Phase 007: 17 files, 266), build pass. A live-mode build contains no sample attendees.

| New test file | Tests | Covers |
|---|---|---|
| `src/app/liveDirectory.test.tsx` | 25 | Onboarding (invite, Set up my profile, Not now without repeats, existing profile); creation with validation, focus, LinkedIn rule, interest dedupe, permitted insert columns only, private by default; changed-field updates, pending state, duplicate prevention, server-confirmed success; failed save keeps values; stale form never restores consent; publication with field list and preview, confirmed only after the server; email consent separate, withdrawal, rejoining does not restore email; publishing blocked while unsaved; refused consent change; deletion keeps agenda and account; nonparticipating viewer browse, approved columns, search by name/organization/title/interest, interest filter, counts, clear filters, detail with safe links, own listing marked; guest, unmatched and MFA admin denied with no directory request; empty vs. failed load; unavailable profiles without disclosure; revocation on refresh; account switch clears immediately; failed refresh keeps recent results with warning; revoked owner cleanup; refused edit re-checks access; axe on directory, detail and profile |
| `src/directory/DirectoryProvider.test.tsx` | 7 | Load on entry, 60 s refresh, no overlapping requests; stale results expire after 5 minutes; first failure is an error; clearing on lost or uncertain eligibility; database denial; late responses for a previous account or conference discarded; refresh after own changes |
| `src/profile/profileFields.test.ts` | 5 | Normalization, validation and limits, LinkedIn hosts, changed-field diff, visible fields and publishability |

Updated: prototype directory and profile tests (new copy, publish confirmation, interest editor), live-mode guest test and onboarding expectation, fake Supabase client (updates, returned rows, `single`, RPCs and the profile triggers).

**Database (development project, each run rolled back):**

| Suite | Result |
|---|---|
| 01 public content | 29/29 |
| 02 eligibility | 20/20 |
| 03 agendas | 16/16 |
| 04 privacy | 28/28 |
| 05 admin | 33/35 (run by the owner in the SQL editor). The 2 failures were exact counts (registrants, memberships) that also counted the one existing development registration and membership; no cross-conference rows were visible. Rewritten to check access to own-conference fixtures and absence of other conferences' rows, so it no longer depends on development data (now 37 assertions) |
| 06 integrity | 26/26 |
| 07 membership | 45/45 |
| 08 agenda status | 9/9 |
| **09 directory and profiles (new)** | 37/37 |

Advisors after the migration: security, the existing INFO (organizations, intentional) and the leaked-password WARN (passwordless sign-in, not applicable); performance, unused-index INFO only. No new findings.

## 9. Browser and hosted verification results
- **Browser (automated, local):** Playwright with Chromium against a local live-mode build, Supabase requests intercepted with a synthetic signed-in eligible attendee, five fictional listings (including long names and organizations) and a fictional own profile. Mobile 390×844 and desktop 1280×900: directory, detail, profile, publish dialog, published profile, directory with own listing. axe-core including contrast: 0 violations; no horizontal scrolling; no console errors. One layout defect found and fixed (the interest "Add" button wrapped on mobile).
- **Hosted:** commit 464bac0 deployed to the development site (Cloudflare Pages check succeeded). Two-account testing on the hosted site has not been done; it needs the owner's devices and accounts.

## 10. Pending owner tests
On https://development.oes-dev.pages.dev with two separately signed-in eligible accounts (A and B). Account B needs its own development registration; adding one for Gen (ordinary attendee, no admin rights) requires the owner's go-ahead.
1. A: sign in, confirm the invitation appears, choose Set up my profile, create a profile with fictional or chosen details. Confirm "Your profile is private."
2. B: open Attendees and confirm A is not listed (B can browse without a profile).
3. A: turn on "Include my profile in the attendee directory", review the field list and confirm.
4. B: Refresh; A appears. Open A's details; no email is shown.
5. A: add a contact email, save, turn on email sharing. B: refresh A's details; the email appears.
6. A: turn email sharing off. B: refresh; the email is gone.
7. A: turn directory participation off. B: refresh the list and reload A's detail URL; both say the profile is not available.
8. A: publish again; email sharing stays off. Then Remove my profile. B: refresh; A is gone.
9. Both: My Agenda still works throughout.

## 11. Deviations and unresolved issues
- **Suite 05 cannot run through the Supabase tool:** its confirmation question for the rolled-back `delete` never reaches the owner. It runs in the SQL editor instead (choose "Run without RLS" for the temporary results table). The rewritten version has not been rerun yet.
- **Names required for any saved profile**, not only for publishing: the existing database constraint requires them.
- **Cross-device updates** appear on the next refresh (about 60 s, Refresh, return or reconnect), not instantly.
- **"Not now"** is not remembered across sign-ins (nothing personal is stored in the browser); the invitation appears only right after sign-in.
- **Unsaved-changes guard** warns on page unload; in-app navigation away from My Profile discards the draft without a prompt.
- **`photo_url`** remains client-writable at the database level (section 7).
- Existing items: bundle size warning, no manual screen reader testing.

## 12. Recommendations for Phase 009
- Decide whether to revoke client writes to `attendee_profiles.photo_url` until secure photo storage exists.
- Approve a variant of suite 05 without a top-level `delete`, so it can run through the Supabase tool like the other suites.
- Consider remembering the onboarding dismissal in the account (`user_profiles`) rather than the browser, if repeated invitations prove annoying.
- Consider an in-app navigation guard for unsaved profile edits.

## 13. Confirmation that production infrastructure remains untouched
- **Production Supabase** (`azmszfrkufuforbgnpjn`): not accessed or modified.
- **Development Supabase:** one function-replacement migration; all test queries in rolled-back transactions; no real participants imported; the owner's account has no profile and was not changed.
- **Git:** `main` not pushed or merged. **Cloudflare:** production deployments stay disabled; Access unchanged. No new services or costs. No secrets in code or docs.
