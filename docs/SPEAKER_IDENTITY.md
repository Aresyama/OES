# Speaker and attendee identity

Phase 013. A speaker record (organizer-managed, public when published) and an attendee account (the person's own) stay separate. An organizer can link them so the speaker sees their sessions and can reuse their published details. Migration `20261210010000_phase013_speaker_accounts`; tests `supabase/tests/15_speaker_accounts.sql` (99 assertions).

## Data
- `public.speaker_accounts` (conference_id, speaker_id, user_id, directory_disclosure, disclosure_consent_at, created_at, created_by). Primary key `(conference_id, speaker_id)`, unique `(user_id, conference_id)`: at most one account per speaker and one speaker per account in each conference. Composite FK to `speakers`, cascade on speaker or account deletion. RLS enabled with no policies and no client privileges; access only through the functions below.
- `attendee_directory.speaker_id`: the published speaker id of a listed attendee who chose to show it, maintained only by triggers (selectable by `authenticated` through the existing directory policy).
- Audit: `speaker.account_linked` and `speaker.account_unlinked` with empty metadata. Consent changes are not audited.

## Rules
- Linking is always an explicit organizer choice: no automatic matching by name or email.
- Only a currently eligible, verified attendee (`private.user_is_eligible`) can be linked. Linking creates no registration, eligibility, membership, admin assignment or consent.
- Linked features (My Presentations, speaker section of My profile) are available only while the account is eligible; `my_speaker_link` returns nothing otherwise. A speaker that is not published returns `speaker_id: null`.
- Directory speaker identification is the attendee's own, default-off choice (`set_speaker_directory_disclosure`). It requires eligibility, a directory listing and a published speaker. It is withdrawn when directory participation ends (opt-out, profile deletion, registrant or membership revocation) and removed with the link; it never shares the contact email.
- Unpublishing a speaker removes the directory badge until republished.
- `create_next_conference` copies no speakers and therefore no links.

## Functions (SECURITY INVOKER wrappers in `public`, bodies in `private`, `authenticated` only)
| Function | Who | Purpose |
|---|---|---|
| `admin_find_speaker_link_candidates(conf, search)` | conference admin, aal2 | Eligible verified attendees matching registration name or email (2+ characters, 25 max): registrant id, name, email, existing link |
| `admin_list_speaker_links(conf)` | conference admin, aal2 | Links with registration name, email, eligibility, linked_at (never account ids) |
| `admin_link_speaker(conf, speaker, registrant)` | conference admin, aal2 | Link; hints `speaker_not_found`, `attendee_not_eligible`, `speaker_already_linked`, `account_already_linked` |
| `admin_unlink_speaker(conf, speaker, linked_at)` | conference admin, aal2 | Unlink if unchanged; hint `link_changed` (40001) |
| `my_speaker_link(conf)` | linked, eligible attendee | `{speaker_id, published, directory_disclosure}` or null |
| `set_speaker_directory_disclosure(conf, enabled)` | linked, eligible attendee | Consent; hints `not_linked`, `not_eligible`, `speaker_unpublished`, `directory_required` |

## Interface
- Admin: speaker editor > **Linked attendee account** (`SpeakerAccountLink`): search, choose, confirm; current link with eligibility badge; remove with confirmation.
- Attendee: More > **My Presentations** (linked accounts only) lists the speaker's published sessions by day with their status, including canceled ones. My profile > **You're a speaker at this conference.**: view speaker profile, My Presentations, **Use speaker information in my attendee profile** (choose fields; values that would replace what the attendee entered start unselected; values go into the unsaved draft only and are saved with Save changes), and the directory checkbox **Show that I'm a speaker in the attendee directory**.
- Directory: a **Speaker** badge on listings with `speaker_id`, and on the attendee detail page a link to the speaker profile and their presentations.
- Speaker links are kept in memory only and are never saved offline.

## Development data
No real person is linked. Linking the owner's account to a speaker, or approving a second eligible development account for testing, needs the owner's explicit approval.
