# Offline access

Phase 013. Attendees can save one conference's **public** information on their device and browse it without a connection. Offline use is read-only: no offline writes and no queued changes.

## What is saved
A snapshot (`src/offline/snapshot.ts`) of published content: conference details, days, session types, tracks, sessions, session speakers, speakers, venues, rooms, announcements, resources (descriptions and external links), sponsors and information.

Never saved: agendas, profiles, the attendee directory, Saved People and private notes (Phase 015A.1), speaker-account links, registrations, account or sign-in data, MFA data, admin data, and any file URL (logos, speaker photos, sponsor logos and uploaded documents are removed, so no signed Storage URL is ever stored; external `http(s)` links without a `token=` parameter are kept).

## How it is built
- Saved only when the attendee chooses **Save for offline use** on `/c/:slug/offline` (More > App and offline use), and refreshed automatically after a successful online load when the saved copy is older than 10 minutes or expired.
- Live mode loads the content through a separate anonymous Supabase client (`getPublicSupabaseClient`: no session, no persistence, no token refresh), so Row Level Security returns only what any visitor may see, whoever is signed in, and assets are not signed. Prototype mode uses the local fictional dataset.
- Any failed request fails the whole save; an earlier copy is kept unchanged. Size limit 2 MB.
- Stored in IndexedDB database `conferenceapp:offline:<mode>`, store `snapshots`, one record per conference slug, written in one transaction. Nothing goes to localStorage or Cache Storage.
- Format version, mode, conference id and slug are checked on every read; every record must belong to the conference and every relationship must resolve. Invalid records are deleted. Snapshots older than 7 days (or dated in the future) are not shown.
- When the server confirms the conference is no longer public, the saved copy is deleted.

## Behavior without a connection
- The app shell comes from the service worker (PWA.md). The conference lookup and content requests fail with a network error (`status 0`, `LiveDataError.network`); only then does the app use the saved snapshot. Server errors, permission errors and "not found" never fall back to saved data.
- A persistent notice: "You're offline. Showing conference information saved on <date and time>. Session times and locations may have changed. Follow organizer instructions for current updates." with **Try to reconnect**.
- The app retries every 30 seconds and on the browser `online` event, and returns to live information on success.
- My Agenda, Attendees, attendee details, My profile and My Presentations show "This needs an internet connection" while showing saved data; they never render private data from storage. Admin and `/account/data` show an offline notice and need a connection for every action.
- No saved copy: "You're offline. Conference information isn't available offline yet. Connect to the internet to load the conference." Expired copy: explains that it is more than 7 days old.

## Shared devices
The snapshot contains only information any visitor can see, so it is not tied to an account and signing out does not remove it. Attendees can remove it on the Offline page. Personal agendas stay online-only; calendar export is the offline option.

## Limits
Saved information can be out of date; announcements reach the device only when it reconnects. Maps, directions, external websites and documents need a connection. Browsers may evict stored data when storage is low. Not an emergency alert service.

## Verification
- Unit: `src/offline/snapshot.test.ts`; live integration `src/app/liveOffline.test.tsx` (anonymous client, no private data or signed URLs, failed save keeps the old copy, remove, cold launch with, without, expired and corrupt copies, online-required pages, reconnect, not-found removal).
- Browser: `scripts/pwa-browser-check.mjs` inspects IndexedDB and Cache Storage after signed-in browsing and saving, launches offline with `context.setOffline(true)`, and reconnects.
- Phase 014 re-run (2026-12-10, OES build): all offline checks in `scripts/pwa-browser-check.mjs` pass; snapshot contents unchanged (public data only, no file links or personal data).
