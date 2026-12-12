# Public launch checklist (Phase 015C)

Opening the production app to attendees is a **separate decision** from deploying the infrastructure (PRODUCTION_ACTIVATION_RUNBOOK.md). The conference stays Draft and the site stays restricted until every item below is checked and the owner approves publication. Nothing publishes automatically.

Responsible: owner unless stated; "organizers" are the authorized organizers.

## Content and configuration
- [ ] **Conference dates and program approved** (OWNER_DECISIONS.md D1): days, sessions, speakers, rooms checked by organizers against the official program; unknown values show "to be announced", never invented.
- [ ] **Branding approved:** installed app name and icon (Outdoor Economy Summit / OES), in-app logo and colors on the real conference.
- [ ] **Registration destinations confirmed:** the registration link points to the official DSE page; the app never takes payment.
- [ ] **DSE status mappings confirmed** (D6) and saved in the import settings.
- [ ] **Attendee support information:** organizer contact and help text in Conference information (who to contact for sign-in problems, how codes work, Wi-Fi tips).

## Data and privacy
- [ ] **Participant import authorized** (D7): who may import, from which DSE export, on which computer; then import and review the preview before committing.
- [ ] **Privacy notice approved and published** in the app's information pages (D8; draft in PRIVACY_NOTICE_DRAFT.md).
- [ ] **Retention and deletion policy approved** (D9), including directory closure timing (D10). The deletion procedure covers `saved_contacts` (Saved People and private notes) as well.
- [ ] **Saved People on production** (Phase 015A.1): `saved_contacts` exists with RLS on and no client privileges; suite 17 passes in `ALL_SUITES.sql`; on the production site, star an attendee with a test account, add a fictional note, confirm a second account cannot see it, then clear it from Your conference data. Privacy notice mentions Saved People and notes.

## Infrastructure and operations
- [ ] **Infrastructure availability:** Supabase plan that does not pause during the season (D4), current deployment healthy, deployment freeze dates set.
- [ ] **Authentication capacity and email plan:** event-window rate limits set (AUTHENTICATION_CAPACITY.md), email plan able to send the expected opening-day volume (Resend Free is not), test emails from the production sender arrive.
- [ ] **Shared Wi-Fi:** venue Wi-Fi checked with the venue; per-network sign-in limits and the mobile-data advice understood by the help desk (AUTHENTICATION_CAPACITY.md "Shared venue Wi-Fi"); attendees encouraged to sign in before arriving.
- [ ] **Organizer access and recovery:** at least two administrators with working authenticators; lost-authenticator procedure known (CONFERENCE_LIFECYCLE.md section 7).
- [ ] **Production backup coverage:** first backup and restore check done (runbook step 22), schedule for the event month agreed (D11).

## Acceptance
- [ ] **Accessibility acceptance:** experienced screen-reader pass (D14) with blocking findings fixed; institutional accessibility review as required.
- [ ] **Production installation and offline:** install on Android and iPhone from `<DOMAIN>`; app name and icon are OES; offline schedule works.
- [ ] **Production smoke and security tests** passed (runbook step 21).

## Publication and distribution
- [ ] **Publication approval:** the owner (and institution, if required) approves going public on a stated date.
- [ ] **Remove the preparation restriction** (runbook section B5) and verify from an unlisted device.
- [ ] **Publish the conference** in Admin > Settings; verify signed out that it appears.
- [ ] **Allow search indexing** (D16): set `DEPLOY_ALLOW_INDEXING=true` in the production Pages environment and redeploy; confirm the `X-Robots-Tag: noindex` header is gone.
- [ ] **Distribute the app URL** (`https://<DOMAIN>/c/<slug>` or the home page) through the organizers' channels: registration confirmation, website, signage, QR code. Do not distribute before publication.
- [ ] Record the launch date and results.
