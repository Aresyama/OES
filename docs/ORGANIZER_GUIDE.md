# Organizer guide

For conference organizers using MeetCairn administration. Everything is done on the website; you never need SQL, dashboards or code. The development site contains fictional data only.

## 1. Signing in
1. Open the site and go to `/admin`. If you are signed in to the attendee app, the account dialog also links to administration.
2. Enter your email address and the 6-digit code you receive.
3. Enter the code from your authenticator app. The first time, you scan a QR code to set the app up.

You can only sign in as an organizer if the project owner has assigned your account to the conference. If you see "Access denied", contact the project owner. Never share your sign-in codes or authenticator codes with anyone, including other organizers.

**Staying signed in safely.** Administration asks for your authenticator code again:
- after **30 minutes without activity** on that device (the screen locks; whatever you were typing is kept, so enter the code and carry on), and
- **8 hours** after you last entered an authenticator code, even if you were active. Ten minutes before, a notice offers **Verify now** so you are not interrupted mid-task.
If you step away, you can also simply sign out. If a request is refused after a long break, reload and verify again.

**Signing in at a busy venue.** Everyone on the venue Wi-Fi shares one internet address, and there are limits on how many sign-in codes can be requested from one address. If attendees see "Too many sign-in requests have come from this network", ask them to wait a few minutes or switch to mobile data, and encourage everyone to sign in before arriving. A short security check may appear before a code is sent; it protects against automated requests.

## 2. Setting up the conference (Settings)
- Name, short name, description and welcome message.
- Dates and time zone. All session times are entered and shown in the conference time zone, not your device's time zone. Changing the time zone never moves existing sessions; dates that would leave existing days outside the conference are refused.
- Contact details, the main registration link and any additional labeled registration links, and the evaluation link.
- Logo (PNG, JPEG or WebP, up to 5 MB) and brand colors. Colors must be dark or light enough to keep text readable; the form explains when a color fails. Recommended Outdoor Economy Summit colors are listed in [BRANDING.md](BRANDING.md). The icon of the installed app is separate and is changed by the technical team, not here.
- Publish, return to draft or archive the conference. Each lists what will happen and asks for confirmation. Attendees see nothing until the conference itself is published. Archiving deletes nothing and you keep access; see [CONFERENCE_LIFECYCLE.md](CONFERENCE_LIFECYCLE.md).
- Attendee directory: close or reopen directory browsing without unpublishing (section 13).
- Next conference: if the project owner has given you conference-creation authority, **Create next conference** prepares next year's draft (section 14).

## 3. Building the program
Work in this order, because sessions refer to the other items:
1. **Program setup**: days, session types and tracks.
2. **Locations**: venues (address and coordinates are optional, useful for outdoor sites) and their rooms.
3. **Speakers**: name, title, organization, biography, links, photograph and featured status. Use the search box to find a speaker.
4. **Schedule**: Add session. Choose the day, start and end time, type, optional track and room, and add speakers in order with optional roles. You can create a new speaker from the session form without losing your work.
   - Overlaps in the same room or for the same speaker are listed. If the overlap is intentional, tick "Save anyway".
   - When clocks change for daylight saving time, a time that does not exist is refused and a time that happens twice asks you which one you mean.
   - Use the filters (day, type, track, location, publication, schedule status) and Clear filters to find sessions. Duplicate creates a new draft copy.

**Linking a speaker to their attendee account** (optional): open the speaker > Linked attendee account > search by the name or email they registered with > Link > confirm it is the same person. Only verified attendees appear. The speaker then sees **My Presentations** in the attendee app and can copy their published speaker details into their own attendee profile. Linking does not register them or show anything in the directory; showing a speaker badge there is their own choice. Use Remove link if you chose the wrong account. If their registration is revoked, linked features stop until it is eligible again.

Items you cannot delete: anything used by a session, sessions that were ever published, and sessions someone saved to their agenda. Cancel those instead.

## 4. Publishing and preview
- New items start as drafts. Publish each item when it is ready. A published session only appears if its day, type, track, room and speakers are published too; the message tells you what is missing.
- **Overview > Publication readiness** lists what still needs attention. Warnings do not stop you from publishing.
- **Draft preview** shows everything, drafts included, with a "Draft preview" label. It is only visible to organizers. **Open attendee app** shows exactly what attendees see.

## 5. During the event
- **Moving a session** (time or room) after it was published marks it Rescheduled. Attendees who saved it keep it in their agenda with the new details.
- **Canceling** keeps the session visible with a Canceled label. Restore brings it back.
- After either change you are offered a draft announcement with the details filled in. Nothing is sent until you publish it.
- **Unpublishing** hides a session; attendees who saved it will see it as no longer available.

## 6. Announcements
Title, message, priority (Information, Update, Urgent), publication time and expiration. Save as draft, publish now, or schedule a publication time. Urgent announcements need an expiration time and appear at the top of everyone's home screen. The app does not send push notifications, text messages or email, and it is not an emergency alert service. Announcements can be published from a phone.

## 7. Files
- Speaker photographs, sponsor logos and the conference logo: PNG, JPEG or WebP up to 5 MB. Presentation and resource documents: PDF up to 25 MB. SVG and other formats are refused.
- Choose the file in the form, then save the form. Replacing a file keeps the old one until the new one is saved.
- **Files** lists every uploaded file and where it is used. Unused files can be removed; files in use cannot.
- Every new file is **checked by the server** after it uploads (format, size, image dimensions, and for PDFs no scripts, attachments or encryption). A file that fails is never shown to attendees; the message explains why, so export it again (for example "Save as PDF" without forms or attachments, or a fresh PNG/JPEG) and upload the new copy. PDFs made by AI tools (for example ChatGPT) often carry a hidden "Content Credentials" attachment and are refused for that reason; open them and use Print > Save as PDF, then upload the printed copy.
- Files uploaded before this check existed show **Not checked by the server**. They keep working where they are already used, but choose **Check file** before using them anywhere new. If the check fails, replace the file.
- Files are private. Attendees get temporary links (valid for up to 15 minutes, renewed automatically) only for files attached to published content. Files are not scanned for viruses; only upload files from trusted sources, and prefer accessible PDFs (tagged, with real text rather than scanned images).

## 8. Registrations
Registration and payment stay in DSE. This app only decides who may use the attendee features.

**Importing a DSE export** (Attendees > Import registrations):
1. Choose or create the registration source (for example "DSE main registration").
2. Choose the `.xlsx` or `.csv` file. You do not need to convert Excel files. The file never leaves your browser; only email, name, status and registration time are sent. Phone numbers are ignored.
3. Check the columns and confirm what each status means (for example "Registered" means eligible). Unknown statuses are never treated as eligible.
4. Review the preview: new, updated, unchanged, duplicate, invalid, excluded and "needs review" rows, with the row numbers from your file. Rows whose email column holds only a number (such as a summary line at the end of a DSE export) are excluded.
5. Approve any proposed revocations or reinstatements individually, then confirm.
6. The result shows what actually changed. Import history keeps the counts (never the file).

Importing the same file again does not create duplicates. People missing from a newer file are never removed automatically, and someone you revoked by hand stays revoked even if a later file lists them.

**Single registrations** (Attendees): add an approved person by hand (speakers, staff, volunteers, complimentary guests), correct a name, correct the email of a registration nobody has claimed yet, revoke access with a reason, or reinstate access. Revoking takes effect immediately; the person's saved agenda and profile are kept.

The Attendees list shows three different things: the registration (from DSE or added by hand), whether that registration may use the app (eligible or revoked), and whether someone has signed in and claimed it (verified). None of these mean the person attended or paid.

## 9. Helping an attendee who cannot get in
- Ask which email address they registered with and which one they sign in with. They must match exactly (letter case does not matter, but dots and `+` parts do).
- Search the Attendees list for their registration email. If it is missing, add them (if approved). If it is revoked, reinstate it if appropriate. If it was never claimed and the email is wrong, correct it.
- Ask them to sign out and sign in again, then open the conference.
- Never ask an attendee for their sign-in code or authenticator code.

## 10. Activity
**Activity** shows the latest 200 administrative changes (what changed and when, without personal details). **Import history** shows each import. These are records, not an undo button.

## 11. Messages you may see
- "This item was updated by another organizer": your changes are still in the form. Review the latest version and save again.
- "You do not have administrator access to do this. Your authenticator verification may have expired…": reload the page and enter your authenticator code again (required every 8 hours).
- "Conference services are temporarily unavailable. Please try again shortly.": the service is down or paused. Your typing on the page is kept; try again in a few minutes, and tell the project owner if it lasts.
- "The file could not be checked by the server right now…" or "Failed server check": see section 7.
- A dependency message (for example "used by a session"): change or remove the session first.

## 12. Needs the project owner (trusted technical support)
- Adding or removing organizers, and granting conference-creation authority.
- Changing the email of a registration someone has already claimed, or moving an account between people.
- Deleting a draft session that cannot be deleted from the website, or other database maintenance.
- Organizer account recovery (lost authenticator app). Procedures: [CONFERENCE_LIFECYCLE.md](CONFERENCE_LIFECYCLE.md#7-organizer-continuity-and-recovery). Keep at least two organizers assigned before the event.

## 13. Closing the attendee directory
Settings > Attendee directory > **Close directory**. Attendees then see "The attendee directory is currently closed for this conference." The conference stays published; schedules, saved agendas and resources keep working; nobody's choices are changed. Attendees' Saved People and private notes are hidden while the directory is closed and come back when you reopen it (closing does not delete them). **Reopen directory** lists again only the attendees who still choose to be listed. Nothing closes or reopens on its own.

## 14. Preparing next year's conference
1. Open the current conference, then Settings > Next conference > **Create next conference**.
2. Enter the new name, short name and web address (you see the attendee address, for example `/c/<web address>`), the confirmed start and end dates and the time zone. Dates are never copied.
3. Choose what to copy: brand colors, session types and tracks are selected; venues, rooms and general information are optional. The number of items is shown. You can copy nothing.
4. Review the summary, including the list of things that are never copied (sessions, speakers, sponsors, announcements, resources, registration and evaluation links, registrations, attendees, agendas, saved people and private notes, activity, files, other organizers), and choose **Create draft conference**. If the connection fails, **Try again** is safe: it never creates two conferences.
5. Choose **Open the new draft conference**. Use **Switch conference** in the Account menu, or `/admin`, to move between conferences.
6. In the new conference: upload the logo, add registration links, review copied venues and information (information is copied as drafts), publish the days, build the program, then import registrations. Publish the conference only when ready. The previous conference is not changed.

## 15. Attendees' own data
Attendees can stop their directory listing, clear their saved agenda, clear their Saved People and private notes, or delete their profile at any time, also after the directory is closed, their access is revoked or the conference is archived, from **Your conference data** (linked from My Profile). If someone's registration is revoked, their directory listing is turned off; after reinstatement they choose again whether to be listed.

### Saved People and private notes (Phase 015A.1)
Verified attendees can star other attendees in the directory to keep a private **Saved People** list (Attendees > Saved People), with an optional short private note about each person. It works like My Agenda for people. Saved lists and notes are private to each attendee: **organizers cannot see them in the administration portal**, there is no report or export, and nobody is notified when they are saved. If someone leaves the directory (or their registration is revoked), they disappear from everyone's Saved People together with the notes about them; rejoining does not bring those back. If an attendee asks about it, point them to Help > Saved People and private notes.

## 16. Installed app and offline use
Attendees can install the app (More > Install the conference app) and save the conference's public information for offline use (More > Save conference information for offline use). Saved information can be out of date: changes reach a device only when it reconnects, so announce important changes on site as well. Personal agendas, the directory, Saved People and private notes, and administration always need a connection.

## 17. Privacy notice
Add the approved privacy notice in Conference information with the category **Privacy** and publish it. It then appears on its own Privacy page, linked at the bottom of Help, instead of in the information list. Separate paragraphs with a blank line.

## 18. Preparing the real conference before it opens
Before attendees are invited, the real conference is prepared privately:
- The project owner gives you access to the conference website and an organizer account; until launch, only people on the owner's list can open the site, and new accounts cannot be created.
- The conference stays a **draft** while you work: attendees cannot see it.
- Enter only official information: dates, sessions, speakers, rooms, contact details and the registration link. Leave anything not yet confirmed empty; the app shows "to be announced".
- Upload the conference logo, speaker photos and documents in Files; wait until each shows "Checked". Prefer links to official web pages over PDF uploads where you can.
- Do not add or import real registrations until the project owner confirms that participant data may be used.
- Do not copy anything from the development (demonstration) site; it contains fictional examples.
- When the content is ready, tell the project owner. Opening the conference to attendees is a separate decision made by the owner, who also removes the private-access restriction and then publishes.

## Known limitations
- No bulk email, invitations or notifications (no push notifications in the installed app).
- No automatic virus scanning of uploaded files.
- Signed file links already handed out keep working until they expire (up to an hour) after content is unpublished.
- No undo or revision history; the activity log records changes but cannot reverse them.
