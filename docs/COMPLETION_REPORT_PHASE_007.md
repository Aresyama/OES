# Completion Report: Phase 007, Live Personal Agenda

Date: 2026-12-05. Branch `development`, commit `93cbd76` (plus this report). Supabase development project `njrhqkhmeipbuqptesyx` only.

## 1. Implementation summary
My Agenda now works in live mode and is stored in `agenda_entries`.

Who can do what:
- Eligible attendees can save and remove sessions from Schedule, Session Details and My Agenda, and the same agenda appears on any signed-in device.
- A guest who taps "Add to My Agenda" is taken through the existing email-code sign-in. The save completes only after membership verification, and only if the session is still published and not canceled.
- Accounts without current eligibility (including administrators without a registration) cannot add sessions. They can still review and remove entries they saved earlier.

Behavior:
- Saves and removals are per entry and optimistic. Failures roll back and reconcile with the server.
- Canceled sessions stay listed with a label but are never newly added.
- Saved entries whose session is no longer public appear as a generic, removable "No longer available" item.
- Home shows the next saved session during the conference.
- A database policy change now also blocks saving canceled sessions through the Data API.

## 2. Existing functionality reused
- **Agenda interface:** `AgendaContext` and `useAgenda()`, which all pages already use. They were extended, not replaced.
- **Pages and controls:** `AgendaToggle`, `SessionCard`, `SessionDetailPage`, `MyAgendaPage` (layout, day grouping, conflict display) and `HomePage` states.
- **Selectors:** `findConflicts`, `overlappingSessions`, `isCanceled`, `compareSessions` and `CalendarExport` with the ICS utilities and stable UIDs.
- **Account and access:** `LiveAuthProvider`, `ConferenceAccessProvider` (membership RPC, re-check on tab return) and `LiveAccountProvider` (sign-in, result and account dialogs).
- **Content:** the Phase 006 published-only content and its refresh cycle.
- **Database:** the Phase 004 `agenda_entries` table, owner-only RLS and composite foreign keys.

## 3. New agenda data-access architecture
**Files**
- **`src/agenda/useLiveAgenda.ts`:**
  - Loads `session_id` rows for the current conference and user, and inserts or deletes single entries, using generated types and the publishable key only.
  - Keeps the confirmed server set plus a pending overlay, keyed by conference and user.
  - Writes nothing to browser storage and never reads prototype data.
- **`src/agenda/LiveAgendaProvider.tsx`:**
  - Joins saved ids to the published content by stable session id and computes conflicts, unavailable entries and status.
  - Provides the result through `AgendaContext`. It is mounted inside `LiveAccountProvider`.

**Agenda status values**

| Status | Meaning |
|---|---|
| `guest` | Not signed in |
| `checking` | Access or agenda still loading |
| `ready` | Eligible to add and remove |
| `restricted` | Signed in without eligibility: owner cleanup only |
| `error` | Initial load failed; never shown as an empty agenda |

**Other changes**
- **Pending save:** `LiveAccountProvider` keeps the request made before sign-in in memory. It runs once access becomes `eligible` and is dropped if the dialog is dismissed or access is refused. The action re-checks that the session still exists and is not canceled or already saved, and the result dialog says what happened.
- **Feature gates:** `agendaConnected` (both modes) and `directoryAndProfileConnected` (prototype only). Attendees and My Profile still show "Not available yet" in live mode.
- **Prototype:** still uses its local demo agenda through the same, extended interface. It cannot add canceled sessions.

## 4. Mutation and refresh behavior
**Saving and removing**
- **Instant feedback:** the control changes immediately and shows "Saving…" or "Removing…" with `aria-busy` while the request is pending. "In My Agenda" appears only after the server confirms.
- **Duplicates prevented:**
  - Further clicks on the same session are ignored while a request is pending.
  - The database primary key prevents duplicate rows.
  - Saving an already saved session (`23505`) and removing an already removed one both count as success.
- **Success:** the confirmed set updates and the live region says "Added to My Agenda." or "Removed from My Agenda.". When the added session overlaps another saved one, the message names it.
- **Failure:**
  - The pending change is dropped, so a failed save disappears and a failed removal comes back.
  - The specified message appears next to the control and in the live region.
  - The agenda then reloads to reconcile. This also covers uncertain outcomes, such as a response lost after the server stored the change.
  - A refused save (`42501`) also re-checks conference access.
  - Writes are never queued offline.

**Refreshing**
- **When the agenda reloads:**
  - On sign-in and on any conference or user change.
  - On returning to the tab after 60 seconds.
  - On `online`.
  - From the Refresh button on My Agenda, which also refreshes public content.
  - Alongside each successful public-content refresh, when the agenda is 55 seconds old or more. There is no separate polling timer.
- **Protecting confirmed changes:** a load that started before a write finished is discarded and repeated, so an older snapshot never undoes a confirmed change. Pending changes overlay any refresh.
- **Account and conference changes:** responses for a previous user or conference are ignored. On sign-out or account switch the previous agenda disappears immediately.
- **Failed refresh:** the last loaded agenda stays visible with "We couldn't refresh your agenda" and Retry, as long as the same user and conference remain.

## 5. Session availability rules
| Session | Add | In an agenda | Conflicts, Home next session, export |
|---|---|---|---|
| Scheduled | Yes | Shown | Included |
| Rescheduled | Yes | Shown with "Rescheduled" at the current time and place | Included, recalculated from current times |
| Canceled | No (interface and database) | Shown with "Canceled" and a Remove control | Excluded |
| No longer public (unpublished or hidden) | No | Generic "No longer available" entry with Remove; no title or other details | Excluded |

- **Unavailable vs. failed loading:** an entry counts as unavailable only when a successful public-content response no longer contains its session. When content fails to load, the last valid snapshot is used.
- **No silent deletion:** entries are never deleted automatically. The database cascade removes them only when a session is deleted, and a refresh then reflects that.

## 6. Security and authorization changes
- **Policy change:** the agenda insert policy now also requires `schedule_status <> 'canceled'`. It was changed with `alter policy`, so the rule was never dropped. Existing entries, owner reads and owner deletes are unchanged.
- **Unchanged and tested:**
  - Owner-only reads and deletes, conference isolation and eligibility-gated inserts.
  - Revoked owners can still clean up their entries.
  - Administrators cannot read others' agendas, and an MFA-verified assignment does not grant attendee eligibility.
- **Privacy:** no activity tracking or analytics. Agenda data stays in memory only and never appears in public-content caches, logs or error messages.

## 7. Database migrations
- **`20261205183304_agenda_excludes_canceled_sessions.sql`:** applied to the development project only, and the local file name matches the recorded version.
  - The first attempt (drop and recreate) needed a confirmation the client could not display, so nothing ran. The owner approved the change, and it was applied as an in-place `alter policy`.
- **Generated types:** unchanged, because policies do not affect them.
- **Database tests:** run on the development project, each in a rolled-back transaction.

  | Suite | Result |
  |---|---|
  | 01 | 29/29 |
  | 02 | 20/20 |
  | 03 | 16/16 |
  | 04 | 28/28 |
  | 06 | 26/26 |
  | 07 | 45/45 |
  | **08 (new)** | **9/9** |

- **Suite 08 covers:**
  - A canceled session cannot be inserted through the Data API by an eligible attendee.
  - A rescheduled session can be.
  - An entry saved before cancellation stays and can be removed.
  - An MFA-verified administrator without eligibility cannot insert.
  - A signed-in user without eligibility cannot insert.
- **Suite 05 (administrator rights) was not rerun.** Its rolled-back `delete` triggered a confirmation prompt that was cancelled automatically. It does not reference agenda tables, so the policy change cannot affect it.
- **Advisors:** no new findings.
  - Security: the existing INFO, plus a WARN about leaked-password protection, an Auth setting that does not apply because sign-in is passwordless.
  - Performance: unused-index INFO only.

## 8. Automated test results
**`npm run check`:** typecheck pass, lint pass (0 warnings), **17 files, 266 tests pass** (Phase 006: 15 files, 232), build pass. The live build contains no prototype sample data.

**New test files**

| File | Tests | Covers |
|---|---|---|
| `src/agenda/useLiveAgenda.test.tsx` | 14 | Loads only this user and conference; idle for guests; optimistic add with pending state and confirmation; repeated clicks make one request; refused save rolls back, is reported as denied and reconciles; lost response reconciles to the server's actual state; failed removal restores the entry; already-saved and already-removed count as success; an older refresh never undoes a newer write; cross-device changes appear without touching pending changes; account-switch and late responses; conference-switch write discarded; failed refresh keeps the agenda and an initial failure is an error; reload on reconnect, on return after 60 seconds and with the public refresh |
| `src/app/liveAgenda.test.tsx` | 20 | Guest save completed after sign-in and verification; pending save refused for a session canceled during verification, with the reason; no save without eligibility; admin with MFA but no registration gets the restricted state and no saves; pending state, duplicate prevention and synchronized controls across pages; failed save not shown as saved; failed removal restored; pre-add overlap warning with the specified copy, add still allowed; My Agenda count, overlaps (adjacent excluded), Canceled and Rescheduled labels, unavailable entry without draft details, ICS export of 4 noncanceled sessions at current times with stable UIDs, axe; removing an unavailable entry; empty state copy; guest prompt; load failure not shown as empty; failed refresh keeps the agenda; cross-device refresh; rescheduled time change recalculates overlaps; revocation switches to cleanup-only and removal still works; sign-out clears the agenda; Home next session excludes canceled and finished sessions; guest sign-in invitation on Home |

**Updated tests:**
- Live mode now expects agenda controls and the agenda invitation.
- Attendees and Profile remain "Not available yet".
- The prototype overlap copy was updated.
- The fake Supabase client gained `insert`, `delete` and controllable read and write timing, and copies its tables so tests cannot leak into shared fixtures.

## 9. Browser and hosted verification results
**Browser checks (automated, local)**
- **Setup:** Playwright with Chrome against a local live-mode build. Supabase requests were intercepted and answered with the fictional schedule and a synthetic signed-in eligible attendee. That attendee had 6 saved sessions: overlapping, rescheduled, canceled, a later day and one draft id that is not public. The clock was fixed at Day 1, 10:45 AM Pacific.
- **Coverage:** mobile (390 by 844) and desktop (1280 by 900); My Agenda, Home, Schedule and Session Details.
- **Results:**
  - axe-core, including contrast: 0 violations.
  - No horizontal scrolling.
  - Adding a session from its detail page made it appear on My Agenda; removing it there worked.
  - No console errors.

**Hosted**
- Commit `93cbd76` deployed to the `oes-dev` preview for `development` with status success.
- Production deployments remain disabled and the Access application is unchanged.
- No hosted or cross-device tests have been run yet. The work environment cannot open the protected site, and real devices and accounts belong to the owner.

## 10. Pending owner tests
On https://development.oes-dev.pages.dev, with the verified owner account:
1. Sign in on a phone.
2. Save several sessions, including two that overlap, and review the overlap warning.
3. Open My Agenda and check the sessions, labels and count.
4. Reload the page.
5. Sign in with the same account on a computer and confirm the sessions are there.
6. Remove a session on either device, then refresh the other (Refresh button or reload) and confirm the change.
7. Export the agenda and open the file in a calendar app.
8. Sign out and confirm the agenda disappears.

These tests change your own development agenda only, which you control. I have not modified it.

## 11. Deviations and unresolved issues
- **Cross-device timing:** another device's changes appear on return to the tab (after 60 seconds), on reconnect, on Refresh, or with the next public refresh (about 60 seconds). They are not instant, because Realtime is excluded.
- **Database suite 05** was not rerun (see section 7).
- **Accessible names:** in Chrome, the agenda buttons' names read "Remove from My Agenda : title", with a space before the colon, because of the visually hidden suffix. This is cosmetic for screen readers.
- **Account dialog:** when a signed-in, not-yet-verified account taps Add, the registration dialog opens. If a later "Try again" verifies the account, the save completes. Closing the dialog drops the request.
- **Existing items:** bundle size (about 690 kB minified, warning predates this phase), no manual screen reader testing, and conference settings refreshed only on page load.

## 12. Recommendations for Phase 008
- Connect `attendee_profiles` and `attendee_directory` behind `ProfileContext` and `listDirectory`, and switch `directoryAndProfileConnected` per feature.
- Reuse the agenda patterns:
  - Status values including `restricted` for owner cleanup.
  - Per-record optimistic writes with reconciliation.
  - Identity-keyed state cleared on sign-out.
  - Use `withdraw_directory_consent` for revoked accounts.
- Decide whether profile edits should save optimistically or wait for the server, since profiles are larger records than agenda entries.

## 13. Confirmation that production infrastructure remains untouched
- **Production Supabase** (`azmszfrkufuforbgnpjn`): not accessed or modified.
- **Development Supabase:** the one migration went to the development project after owner approval. All test queries ran in rolled-back transactions. No real registrants were imported, and the owner's own agenda was not changed.
- **Git:** `main` was not pushed or merged.
- **Cloudflare:** production deployments stay disabled and Cloudflare Access is unchanged.
- **No new costs:** no new services, plans or projects.
- **No secrets** in code, configuration or documentation.
