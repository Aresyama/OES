# Accessibility review (Phase 014)

Target: WCAG 2.2 AA. This is a technical review by the development team; it is not an institutional accessibility conformance review, which the university must still perform (see PRODUCTION_READINESS.md).

## Automated checks (2026-12-10)
| Check | Scope | Result |
|---|---|---|
| Vitest + axe-core (jsdom) | Attendee, account and administration routes in the test suites | No violations (part of `npm run check`) |
| `scripts/perf-a11y-browser-check.mjs` (Chromium, 390 px, generated CSP applied) | Home, Schedule, Session, Speakers, My Agenda, Attendees (250 listings), My profile, Install, administrator sign-in | No axe violations (WCAG 2.0/2.1/2.2 A and AA rules), no horizontal overflow, no CSP violations |
| `scripts/admin-browser-check.mjs` (Chromium, 375 and 1280 px) | All 19 administration screens, create-next wizard, Files with the new "Not checked by the server" badge and "Check file" button, inactivity lock dialog | No axe violations, no overflow, touch targets at least 44 px; lock dialog keeps focus inside and Escape does not dismiss it |
| `scripts/pwa-browser-check.mjs` (Phase 013) | Install page, offline states | No violations (not changed in Phase 014) |

Automated tools find roughly a third of WCAG issues. The manual procedures below are required before production.

## Phase 014 changes reviewed
- **Sign-in security check (Turnstile):** the widget is Cloudflare's own accessible challenge (keyboard and screen-reader support, usually invisible). The app adds a labelled status line (loading, ready, expired, failed, blocked) announced politely, and a "Try the security check again" button. Sending stays disabled, with the reason in text, rather than failing after submission. Manual check required once a site key is configured.
- **Error copy:** every authentication error is text in an alert region, never color alone.
- **Administrator lock:** native modal `<dialog>` with a heading as its accessible name; the page behind is `inert`; focus moves to the code field; Escape does not dismiss it; the dialog offers only verification or "Sign out instead". Warnings two minutes before the inactivity lock and ten minutes before the 8-hour limit use a live alert with a button, so keyboard and screen-reader users get time to respond (WCAG 2.2.1 Timing Adjustable: the user can extend the session before it locks, and no data is lost when it does).
- **File check badges:** text labels ("Checked", "Failed server check", "Not checked by the server") with the reason in text.
- **Brand colors:** the Settings form refuses primary and secondary colors below 4.5:1 against white text and subtle and background colors below 4.5:1 behind secondary text. The supplied OES palette passes (BRANDING.md). The accent stays decorative.
- **Install icons:** decorative; the installed name "Outdoor Economy Summit" is the accessible name on home screens.

## Known gaps
- Real Turnstile behavior with screen readers is untested here (no site key in this environment).
- Screen-reader testing: the owner tried TalkBack on Android on 2026-12-11. Content was read, but the result is inconclusive for a first-time user. A pass by an experienced screen-reader user (for example through the university's accessibility office) is recommended before production.
- PDF resources uploaded by organizers are not checked for accessibility (tagging, reading order). Organizers must supply accessible PDFs (ORGANIZER_GUIDE.md).
- Map links and external registration pages are outside this app's control.

## Manual screen-reader procedures
Use the hosted development site. Record pass or fail with device, OS and browser versions. A step fails if any content or control cannot be reached, is not announced with a meaningful name, role and state, or traps focus.

### Android, TalkBack (Chrome and the installed app)
1. Settings > Accessibility > TalkBack on. Open the site; swipe right through the Home page: conference name (heading level 1), dates, announcements, navigation tabs announced with names and "selected" state.
2. Schedule: change day with the day buttons; the new day is announced. Open a session; double-tap "Add to My Agenda"; the change is announced.
3. Sign in: email field label, "Send code"; with a security check configured, the status line is read; enter the code (keyboard shows digits); errors are read automatically.
4. Attendees: search field, filter, list items read name and organization; Speaker badge read as text.
5. Install the app; reopen from the home screen; the app name is read as "Outdoor Economy Summit".
6. Offline (airplane mode): "You're offline" notice is read; private pages announce that they need a connection.

### iPhone, VoiceOver (Safari and the home-screen app)
1. Settings > Accessibility > VoiceOver on. Repeat steps 1 to 4 above with swipe navigation and the rotor (Headings, Links, Form controls).
2. Add to Home Screen from Safari's share menu (follow the Install page steps); confirm the name "Outdoor Economy Summit" and the OES icon.
3. Rotor > Headings on Schedule: each day and time group is reachable.
4. Offline in the home-screen app: as Android step 6.

### Windows, Narrator or NVDA (Edge or Firefox) for administration
1. Sign in to `/admin`, verify with the authenticator code; headings and the navigation landmark are announced.
2. Settings: tab through color fields; a low-contrast value produces an error message that is read and linked to the field.
3. Files: upload a PDF; progress and the server check result are announced; "Check file" on an older file reports the result.
4. Leave the browser idle for 30 minutes (or set the device clock forward): the "Administration locked" dialog is announced, focus is in the code field, Tab stays inside the dialog, and nothing behind it is reachable. Enter a code; you return to the same page with unsaved input intact.
5. Import registrations: the preview table is read with headers; errors are announced.

### Keyboard only (any desktop browser)
Tab through every page: focus is always visible, order follows the layout, no traps except the intended modal lock, and every action is reachable without a mouse.
