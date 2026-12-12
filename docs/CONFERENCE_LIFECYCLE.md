# Conference lifecycle and annual reuse (Phase 012)

How a conference moves from preparation to archive, how next year's conference is prepared on the website, and how organizer access is kept and recovered. Organizer-facing steps are in [ORGANIZER_GUIDE.md](ORGANIZER_GUIDE.md); authorization details in [SECURITY_MODEL.md](SECURITY_MODEL.md).

## 1. Publication states
A conference is always in one of three states, changed only by an administrator in **Settings > Publication**. Each change shows its consequences before you confirm.

| State | Who sees it | What is kept |
|---|---|---|
| Draft | Only its administrators (Settings, Draft preview) | Everything |
| Published | Everyone at `/c/<web address>`; each item also needs to be published | Everything |
| Archived | Only its administrators; marked as finished | Everything: nothing is deleted, other conferences are unaffected |

- Returning to draft or archiving hides the conference from attendees immediately; their eligibility, agenda saving and directory access stop with it (enforced by the database).
- Before, during and after the conference, the attendee app adjusts its presentation from the conference dates. Status never changes automatically: a conference is not archived because its end date passed.
- Administrators keep full access to their archived conferences and can return them to draft or publish them again.

## 2. Preparing next year's conference
**Settings > Next conference > Create next conference** (shown only to accounts with conference-creation authority, see section 4).

1. **Details:** choose the conference to start from (only conferences you administer in an organization where you may create conferences), the new name, short name, web address (shown as `/c/<web address>` before you confirm) and confirmed start and end dates (at most 14 days), and the time zone. Dates are never copied or guessed.
2. **Configuration:** choose what to copy, with the number of records for each.
   - Default: brand colors, session types, tracks.
   - Optional: venues, rooms (only with their venues), general conference information (copied as drafts).
   - You can also copy nothing.
3. **Review and create:** check the summary, including what is never copied, then create. The new conference opens as a **draft**; only you are assigned to it.

What the new conference gets:
- One draft day for every date from the start date to the end date.
- New copies of the selected records, with new identifiers. Rooms point at the copied venues. Editing a copy never changes the previous conference.
- No sessions, session times, speakers or speaker assignments, speaker-account links (Phase 013), sponsors, announcements, resources, registration or evaluation links, registrations, registration sources or status meanings, import history, memberships, attendee profiles, directory records or consent, saved agendas, Saved People and private notes (Phase 015A.1), activity history, files, or other administrators.

The previous conference is not changed. Existing MeetCairn accounts can be reused, but nobody can use the new conference's attendee features until they are registered for it (imported or added by hand).

### Files and branding
Uploaded files belong to one conference and are never shared between conferences. Upload the logo again for the new conference (Settings > Conference logo), and upload speaker photographs, sponsor logos and documents again only where permission still applies. Do not assume that photographs, sponsor logos or presentation materials may be reused year after year.

### Safety of the creation step
Creation is one database operation (`create_next_conference`): it either completes entirely or changes nothing. If the connection drops, choose **Try again**: the same request is recognized and returns the conference already created instead of creating a second one. Two organizers who choose the same web address at the same time cannot both succeed. Each creation is recorded in the new conference's Activity.

## 3. Attendee directory availability
**Settings > Attendee directory** opens or closes directory browsing for one conference without unpublishing it.
- Closed: attendees see "The attendee directory is currently closed for this conference." Listings and individual attendee pages are refused by the database, and listings already on an attendee's screen are cleared at their next refresh (within a minute, or when they return to the page). Saved People and private notes are hidden but kept, and return after reopening for attendees who are still eligible and saved people who are still listed. Schedules, saved agendas and resources keep working.
- Closing and reopening never change anyone's own choices. After reopening, only attendees who still choose to be listed appear, and email addresses are shared only where the attendee chose to share them.
- Reopening is always an explicit administrator action. Nothing closes or reopens automatically, and nothing is deleted on a schedule. Existing directories stay open after this phase is installed.
- Possible later enhancement (not implemented): an optional closing date set by the organizer.

## 4. Who can do what
| Action | Requirement |
|---|---|
| Administer a conference | Assignment to that conference (trusted provisioning) and a verified authenticator sign-in (aal2) |
| Create a conference | Administrator (aal2) of the source conference **and** a separate conference-creation grant for its organization (`conference_creators`). Being a conference administrator never implies it |
| Grant creation authority or assign administrators | Trusted technical support only (SQL Editor on the database), with the project owner's confirmation |

The new conference always belongs to the source conference's organization; the browser cannot choose another organization or other administrators.

## 5. Revocation and directory consent
Revoking a registration (by hand or through an approved import revocation) or a membership turns off that person's directory listing and email sharing for that conference at once. Their private profile details stay for them to manage. Reinstating the registration does **not** list them again: they choose again in My Profile.

## 6. Data owners after access ends
Attendees can always manage their own data, even when the directory is closed, their access was revoked, or the conference was returned to draft or archived: **Your conference data** (`/account/data`, linked from My Profile) lets a signed-in person stop directory listing, clear a saved agenda, clear Saved People and private notes, or delete a profile for any conference. It shows only their own data.

## 7. Organizer continuity and recovery
Keep **at least two individually assigned administrators** for every conference well before the event, each with their own account and authenticator app. Never share accounts, sign-in codes or authenticator devices.

### Adding an administrator (trusted technical support)
1. The person signs in once to the site with their own email (this creates their account).
2. In the development project's SQL Editor, the project owner (or someone they authorize) runs:
   ```sql
   insert into public.conference_admins (conference_id, user_id, created_by)
   select c.id, u.id, null
   from public.conferences c, auth.users u
   where c.slug = '<conference web address>' and u.email = '<their email>';
   ```
3. The person opens `/admin`, signs in, and sets up their authenticator app.

### Granting conference-creation authority (trusted technical support, owner confirmation required)
```sql
insert into public.conference_creators (organization_id, user_id)
select c.organization_id, u.id
from public.conferences c, auth.users u
where c.slug = '<an existing conference of the organization>' and u.email = '<their email>';
```
Remove it with `delete from public.conference_creators where user_id = (select id from auth.users where email = '<email>');`.

### Lost authenticator device
1. The organizer tells the project owner through a known channel (not just an email request).
2. The owner confirms the person's identity independently.
3. Trusted support removes the person's MFA factor in the Supabase dashboard (Authentication > Users > the user > remove factor). No MFA bypass exists in the application.
4. The organizer signs in again and enrolls a new authenticator app.

### Lost administrator access or organizer departure
- Remove the departing organizer's assignment: `delete from public.conference_admins where conference_id = (select id from public.conferences where slug = '<slug>') and user_id = (select id from auth.users where email = '<email>');` and any creation grant.
- Assign a replacement as above. The replacement's account must be their own.
- If no administrator remains, trusted support assigns a new one; this is why two are recommended.
- Gen, Calder or any other stakeholder receives administrative access only with the project owner's explicit authorization.

Ordinary rollover (creating next year's conference, building its program, importing registrations) needs no technical help once authority has been granted.
