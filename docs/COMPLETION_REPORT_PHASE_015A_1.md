# Completion report: Phase 015A.1, Saved People and private networking notes

Date: 2026-12-12. Branch: `development` only. Production (`azmszfrkufuforbgnpjn`) stayed paused and was not accessed. `main` was not touched. No services were purchased, no hosted project was created, Cloudflare Access was not changed, the development database was not reset and no real participant records were imported.

## 1. Summary
Eligible attendees can now save other attendees with a star, see them on a private **Saved People** tab of the Attendees page, and keep one private plain-text note per saved person (up to 1,000 characters). Saved entries and notes sync across the owner's devices, are never shown to the saved person or to organizers, and are removed permanently when the saved person leaves the directory, deletes their profile or loses eligibility. Status: implemented, verified, applied on development; owner acceptance pending (section 12).

## 2. Scope delivered
- Attendees page tabs "All Attendees (N) | Saved People (N)" (no new navigation item; the tab is kept in the address as `?view=saved`).
- Star on every directory card and on the attendee profile page: outlined when not saved, filled when saved, a pending state while the server confirms, one tap, no duplicates, optimistic with reconciliation and recovery after a failure, list and profile always agree, no star on your own listing.
- Removing a person who has a note asks "Remove saved person? / This will also delete your private note about this person. / Keep person / Remove person".
- Saved People tab: privacy statement, the same cards with "You have a private note", View profile, Add note / Edit note; search covers name, organization, title, interests and your own note text (note text never reaches the shared directory search); empty state "Keep track of the people you meet." with "Browse attendees"; a load error is shown as an error with "Try again", never as an empty list.
- Note editor "My private note" with supporting text, guidance against sensitive information, character counter, explicit Save, Cancel and Delete note, server-confirmed saves, the draft kept after a failed save, a conflict message when the note changed on another device, and unsaved-changes protection that never blocks sign-out.
- Your conference data: count of saved people and "Clear saved people and notes".
- Help: new section "Saved People and private notes".

## 3. Database changes
Migration `20261212170000_phase015a1_saved_contacts` (applied on development by the owner through the SQL Editor, recorded in `supabase_migrations.schema_migrations`):
- `attendee_directory`: unique `(conference_id, attendee_profile_id)` (replaces the plain index) so saved entries can reference a listing.
- `saved_contacts (conference_id, owner_user_id, target_profile_id, note, note_version, created_at, updated_at)`: primary key per owner, conference and person; composite foreign key to the listing with `ON DELETE CASCADE`; note 1 to 1,000 characters, not blank, no control characters; ids immutable; self-save refused by trigger. No profile data is duplicated.
- RLS enabled and every client privilege revoked; access only through `list_saved_contacts`, `save_contact`, `remove_saved_contact`, `set_saved_contact_note`, `clear_saved_contacts` (definer functions in `private`, `search_path = ''`, public invoker wrappers). Note edits require the expected `note_version` (optimistic concurrency).
- `my_conference_data()` returns `saved_contact_count`.
- Types regenerated from development; advisors re-run (section 10).

## 4. Lifecycle behavior
| Event | Effect on saved entries and notes |
| --- | --- |
| Saved person hides email or speaker details | Respected automatically; Saved People shows the same directory projection |
| Saved person leaves the directory, deletes their profile, or their registration or membership is revoked; account deleted | Listing deleted, so saved entries and notes are deleted permanently; rejoining does not restore them |
| Organizer closes the directory | Hidden, kept; shown again when reopened |
| Owner of the notes loses eligibility | Access denied; "Clear saved people and notes" still works from Your conference data |
| Conference archived | Follows the directory lifecycle; cleanup still available |
| Next conference created | Never copied |
| Save and withdrawal at the same moment | Safe: the save locks the listing (`FOR KEY SHARE`); either the save is refused or the withdrawal removes it |

## 5. Security and privacy
- Only the owner can read or change their saved entries; other attendees, organizers and administrators (even with MFA at aal2) get no access (suite 17).
- No notifications, analytics, audit-log entries, error-report or console output contain note text; the API maps server hints to outcomes and never logs.
- Notes are stored as plain text and rendered as text (no markup). They are protected by access rules and encryption at rest; they are **not** end-to-end encrypted, and privileged infrastructure operators can technically access them. The copy never claims otherwise.
- Privacy copy on the tab: "Saved people and notes are private to you. Saving someone does not notify them. If someone leaves the attendee directory, their saved entry and any associated note will be removed."

## 6. Attendee experience
Cards keep their existing layout, with the star in its own 44 px target to the right. On the profile page a full "Save person" / "Remove from Saved People" button and a "My private note" section. While a note is being edited the All Attendees tab is disabled and leaving the page asks first. Demonstration mode (fictional data) supports the whole flow in memory.

## 7. Accessibility
Star and buttons have names that include the person ("Save Alex Rivera", "Remove Alex Rivera from Saved People", "Saving Alex Rivera…"); state changes, saves, failures and conflicts are announced briefly; the note field is described by its help text, counter and error; dialogs are native and keyboard-operable; no state is shown by color alone. Axe finds no violations at 390 px and 1280 px, and 320 px with 200% text has no overflow in the page content.

## 8. Data on the device
Saved entries and notes are kept in memory only: no IndexedDB, localStorage, sessionStorage, Cache Storage or service-worker caching, and they are absent from the offline snapshot. State is keyed by conference and account and cleared on sign-out, account switch, conference switch, eligibility loss or denial. The browser check inspected all four stores after saving and writing a note (section 10).

## 9. Documentation updated
DATABASE_SCHEMA, SECURITY_MODEL, PRIVACY_DATA_INVENTORY, ORGANIZER_GUIDE, DEMONSTRATION_GUIDE (walkthrough step 6a for Gen and Calder), OFFLINE, CONFERENCE_LIFECYCLE, PRIVACY_NOTICE_DRAFT, OWNER_DECISIONS (D9 retention wording), RELEASE_CANDIDATE (22 migrations, 802 assertions), PRODUCTION_ACTIVATION_RUNBOOK (22 versions, the Phase 015B production migration inventory), SEASONAL_MAINTENANCE, PUBLIC_LAUNCH_CHECKLIST (Phase 015C items), PRODUCTION_READINESS, SECURITY_REVIEW addendum, DEVELOPMENT_STATUS, DECISIONS 133–137, ARCHITECTURE, PROJECT_SPEC, in-app Help.

## 10. Test results
| Check | Result |
| --- | --- |
| Database suites 01–17, local PostgreSQL 16 | 802 assertions pass (new suite 17: 109) |
| Database suites 01–17 on development (owner, `ALL_SUITES.sql`) | All passed, 2026-12-12 |
| Concurrency checks, two real connections | 22 of 22 (new: withdrawal then save refused, save then withdrawal removes, simultaneous note edits conflict) |
| `npm run check` (typecheck, lint, tests, build) | Pass, 509 tests (new `liveSavedPeople.test.tsx` 22, prototype Saved People test) |
| `scripts/saved-people-browser-check.mjs` (Chromium, generated CSP) | Pass: mouse and keyboard save, remove confirmation, note save and conflict, search by note, profile page, axe at 390/1280 px and 320 px with 200% text, storage inspection (no names or note canary in any store), offline cold launch |
| `scripts/perf-a11y-browser-check.mjs` | No axe, overflow or CSP issues on all 9 pages |
| Security advisors (development) | `rls_enabled_no_policy` INFO ×4 (intentional, including `saved_contacts`); existing leaked-password WARN |
| Performance advisors (development) | Unused-index INFO ×13 only |

## 11. Deployment
Pushed to `development`; Cloudflare Pages `oes-dev` deploys it behind Cloudflare Access. The commit and the Pages check result are recorded in DEVELOPMENT_STATUS.md and the Phase 015A.1 thread.

## 12. Owner acceptance checklist (development site, fictional note text only)
Use your own development account (A) and the second eligible development account (B), both opted in to the directory.
1. As A, open Attendees: tabs read "All Attendees (N)" and "Saved People (0)".
2. Your own card has no star.
3. Tap the star on B's card: it fills, the Saved People count becomes 1, and B is not notified.
4. Double-tap quickly on another card: only one saved entry appears.
5. Open B's profile: it shows "Remove from Saved People" and "My private note".
6. Add a fictional note (for example "Met at the demo; follow up on trails"), Save: it shows as saved.
7. Saved People tab: B's card shows "You have a private note"; searching a word from the note finds B; the same word in All Attendees finds nothing.
8. Edit the note, then try to leave the page without saving: you are asked first. Sign out still works.
9. Type past 1,000 characters: the counter warns and Save is refused.
10. On a second device or browser as A, the saved entry and note appear.
11. Change the note on one device, then save a different change on the other: a conflict message appears and your draft is kept.
12. Sign in as B: B sees nothing of A's Saved People or note, and Attendees shows nothing new.
13. Remove B (who has a note): the confirmation "Remove saved person?" appears; Keep person keeps it, Remove person deletes it.
14. Save B again with a note, then as B leave the directory and rejoin: A's entry and note are gone for good.
15. As A, Your conference data shows the count; "Clear saved people and notes" empties the tab.

## 13. Phase 015B and 015C impact
- Phase 015B (production provisioning) must apply 22 migrations, including `20261212170000_phase015a1_saved_contacts`, and run `ALL_SUITES.sql` with suite 17 (PRODUCTION_ACTIVATION_RUNBOOK.md step 6).
- Phase 015C (public launch) checklist: Saved People check on production, privacy notice covering Saved People, retention covering `saved_contacts` (PUBLIC_LAUNCH_CHECKLIST.md).

## 14. Known limitations and deviations
- The star uses a changing accessible name instead of `aria-pressed` (allowed as equivalent; same pattern as Add to My Agenda). DECISIONS 134.
- If the saved person loses eligibility only at the sign-in level (email changed or unconfirmed), they disappear from Saved People at once, but the entry is deleted only when their registration or membership is revoked or their listing ends. DECISIONS 137.
- The All Attendees tab is disabled while a note is being edited. DECISIONS 135.
- At 320 px with 200% text the existing bottom navigation pills overflow slightly (present before this phase; outside Saved People).
- Not end-to-end encrypted (section 5).

## 15. Stopping point
Phase 015A.1 is complete pending owner acceptance. Production remains paused and untouched. Phase 015B has not started and needs explicit owner approval.
