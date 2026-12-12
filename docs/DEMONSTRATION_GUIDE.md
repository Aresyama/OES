# Demonstration guide

How to show MeetCairn to approved stakeholders (for example Gen and Calder) using the protected development site. All conference content there is **fictional**; never show real attendee information, credentials or registration exports.

- Site: https://development.oes-dev.pages.dev (Cloudflare Access, then MeetCairn sign-in). No production deployment, public endpoint or extra hosting is used for demonstrations.
- Data: Supabase development project `njrhqkhmeipbuqptesyx`, fictional conference "Outdoor Economy Summit 2027" (`/c/oes2027`), clearly labeled "Development environment: fictional data only".

## 1. Giving a reviewer access
1. **Cloudflare Access** (owner): Cloudflare Zero Trust > Access > Applications > "oes-dev - Cloudflare Pages" > Policies > edit the Allow rule and add the reviewer's email address. Never add "Everyone". The reviewer then receives a one-time PIN by email when they open the site.
2. **Ordinary attendee testing** (no administrative privileges): in `/admin/c/oes2027/attendees`, choose **Add registration**, enter the reviewer's email and name (access source: manual). The reviewer signs in with that same email on the site and becomes a verified attendee. Revoke the registration afterwards if access should end.
3. **Administrator testing** (only with the owner's explicit authorization): assign the reviewer to a conference as described in [CONFERENCE_LIFECYCLE.md](CONFERENCE_LIFECYCLE.md#adding-an-administrator-trusted-technical-support). They must set up their own authenticator app at `/admin`; accounts and authenticator devices are never shared. Remove the assignment after the demonstration if it is no longer needed.

## 2. Keeping the demonstration program current (no code)
- Use the administration portal: Schedule, Speakers, Venues and rooms, Announcements, Resources, Conference information.
- Keep fictional content clearly fictional (example.test addresses, "Example" organizations).
- Do not change the owner's own test profile, agenda, registration or acceptance-test records for a demonstration. Use a separate reviewer registration instead.
- Expired announcements disappear automatically; publish a fresh one before a demonstration if the home page should show one.

Review of the current demonstration data (2026-12-09): 3 published days with 14, 10 and 7 published sessions; 7 published speakers; 3 venues and 8 rooms; 2 live announcements; 6 published information items; 3 sponsors; 5 resources (1 available, 4 "coming soon"); 1 canceled and 1 draft session left from acceptance testing. Not set: conference logo, registration link and organizer contact (they show as "to be announced", which is correct until official values exist). Optional before a demonstration: publish one more available example resource and a current announcement.

## 3. Walkthrough (about 15 minutes)
1. **Conference homepage** `/c/oes2027`: welcome, dates, urgent announcements, quick links.
2. **Schedule**: switch days, filter by type, track and location, search.
3. **Session and speaker details**: open a session, then its speaker; show the venue and room.
4. **Real authentication**: Account > Sign in with an approved reviewer email, enter the emailed code.
5. **Personal agenda**: save two sessions, open My Agenda, show conflict marking and calendar export.
6. **Optional attendee directory**: My Profile > include in directory (explain it is off by default and revocable), then Attendees.
6a. **Saved People and private notes** (Phase 015A.1; needs a second listed account): in Attendees, tap the star on another attendee (no confirmation). Open the **Saved People** tab: the count updates and the card shows View profile and Add note. Add a fictional note ("Talk about trail grants"), Save note, then search for "grants" to show that notes are searchable only here. Explain: private to the attendee, organizers cannot see it, nobody is notified, and if the person leaves the directory the entry and note are removed. Remove the person again to show the "Remove saved person?" confirmation when a note would be deleted.
7. **Administration portal** (organizer account with authenticator): `/admin`, choose the conference, show the Overview readiness list.
8. **Session rescheduling**: Schedule > open the session saved in step 5 > change its time > save; accept the offered draft announcement.
9. **Preservation of the saved agenda**: back in the attendee app, My Agenda still contains the session with its new time and a Rescheduled label.
10. **Announcement publication**: publish the draft announcement; it appears on the attendee home page after refresh.
11. **DSE Excel import preview**: Attendees > Import registrations > choose a **synthetic** `.xlsx` file > map columns and statuses > show the preview. Cancel instead of committing unless the file is disposable test data.

12. **Install the app** (Phase 013): More > Install the conference app. On a phone, follow the steps shown (iPhone: Share > Add to Home Screen; Android Chrome: Install app). Open it from the home screen.
13. **Offline use**: More > Save conference information for offline use > Save for offline use. Turn on airplane mode, reopen the app: the schedule and session details load with a "You're offline" notice showing when the information was saved; My Agenda, Attendees (including Saved People and notes) say they need a connection. Turn airplane mode off and choose Try to reconnect.
14. **Speaker linking** (needs a second, fictional eligible account; ask the project owner first): Admin > Speakers > edit a speaker > Linked attendee account > search > Link. In the attendee app that account sees More > My Presentations and a speaker section in My Profile.

Optional: Settings > Create next conference (fictional future dates and a test web address), then archive that test conference afterwards.

## 4. Pre-demonstration checklist (Phase 014; the day before and one hour before)
1. **Supabase awake:** open the development project in the Supabase dashboard. If it says paused, choose Resume project and wait until it is healthy (several minutes). Free projects pause after a week of little use.
2. **Site loads:** open https://development.oes-dev.pages.dev, pass Cloudflare Access, and confirm the conference home page shows live content (no "temporarily unavailable" message).
3. **Latest version:** in Cloudflare Pages `oes-dev`, the latest `development` deployment succeeded and its commit matches the release candidate in RELEASE_CANDIDATE.md (or a later approved commit). On a device, `https://development.oes-dev.pages.dev/sw.js` shows the `BUILD_ID` of the running build; an installed app picks up a new build after it is reopened (PWA.md). Do not deploy within an hour of the demonstration.
3a. **OES branding:** the home page shows the OES logo and green colors; More > Install shows "Outdoor Economy Summit"; an installed phone shows the OES icon (iPhone keeps an older icon until the app is removed and added again).
4. **Email codes arrive:** sign in with your own address; the code email arrives within a minute. Check the Resend dashboard is below 100 emails for the day (free plan limit, resets at 5 PM Pacific in summer, 4 PM in winter).
5. **Security check:** if Turnstile is enabled, the check appears and the Send code button enables.
6. **Administrator:** your authenticator app works at `/admin` (verification lasts 8 hours; the screen locks after 30 minutes idle, so verify again just before you start).
7. **Content current:** publish a current announcement; check the schedule day you plan to show; Files shows no "Failed server check" items you intend to use.
8. **Reviewer access:** reviewer emails are in the Cloudflare Access policy and, for attendee testing, registered.
9. **Devices:** phones charged, the installed app opened once online (so offline information is saved again if you will show offline use), airplane mode off.
10. **Fallback:** if Supabase cannot be resumed in time, demonstrate with saved offline information on an installed device and explain the outage message; do not switch to production.

## 5. Before and after
- Before: confirm the reviewer is in the Cloudflare Access policy and, for attendee testing, registered; publish a current announcement.
- After: revoke temporary registrations and administrator assignments that are no longer needed; archive any disposable test conference; never archive or unpublish `oes2027`.
