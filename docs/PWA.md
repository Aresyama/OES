# Installable app (PWA)

Phase 013, updated in Phase 014. The conference app can be installed from the browser on phones, tablets and desktops. There is no app store package and no push notifications.

## Identity
Phase 014 made the installed identity a build-time choice (`VITE_INSTALL_BRAND`, `pwa/installBrandPlugin.ts`; details in BRANDING.md):
- `branding/<brand>/brand.json` gives the name, short name, description, theme and background colors; `branding/<brand>/icons/` holds the icons. The plugin generates `manifest.webmanifest` and copies the icons at build time and fills the `%BRAND_*%` placeholders in `index.html` (title, `apple-mobile-web-app-title`, theme color, favicon, Apple touch icon).
- **Development site:** the `development` branch builds with `oes`: installed name **Outdoor Economy Summit**, short name **OES**, theme `#2e5445`, background `#f9f1dc`, icons derived from the supplied OES artwork.
- **Default:** `meetcairn` (platform brand) for any other build.
- Unchanged from Phase 013: `id` and `start_url` `/`, `scope` `/`, `display: standalone`, and `crossorigin="use-credentials"` on the manifest link. Keeping `id` stable means an installed MeetCairn development app updates its name and icons in place rather than becoming a second app.
- `start_url` `/` redirects to the current default conference (`appConfig.demoConferenceSlug`), so an installed app never pins a past conference.
- One installation and one service worker serve every conference route; inside the app each conference keeps its own name, colors and uploaded logo. Uploading a conference logo never changes installed icons.

### Replacing the icons and update behavior
Regenerate with `scripts/derive-oes-brand-assets.py` (or export the same file names and sizes, maskable artwork inside the central 80% circle), run `npm run check` (tests verify sizes and that every brand is complete), deploy. The service worker build id includes the brand files, so a new deployment replaces the cached manifest and icons. Installed apps then update on the platform's schedule: Android Chrome checks the manifest periodically (typically within a day of launching the app) and may update the name and icon silently or after a prompt; desktop Chrome and Edge similarly; **iOS keeps the name and icon from installation time** until the app is removed and added to the Home Screen again. Owners who installed the MeetCairn-branded development app before Phase 014 should expect this.

## Service worker
Custom worker, no Workbox or `vite-plugin-pwa` (DECISIONS 110).
- Template `pwa/service-worker.js`; `pwa/serviceWorkerPlugin.ts` emits `dist/sw.js` after Vite's HTML plugin, with an explicit precache list: the HTML entry (cached as `/`, because Cloudflare Pages redirects `/index.html` to `/` and redirects are refused), hashed `assets/*.js|css|woff2` of this build, the manifest and icons. Source maps, images and anything else are not precached. Build id: hash of the file list and the brand files' content; cache name `conferenceapp-shell-<build id>`.
- Install: fetches each file with `cache: 'reload'`, `credentials: 'same-origin'`, `redirect: 'error'`; refuses error responses, redirects, opaque responses, and HTML returned for a non-HTML asset (for example a Cloudflare Access sign-in page). A failed precache fails the install, and the previous version keeps running.
- Activate: deletes older `conferenceapp-shell-*` caches, then `clients.claim()`.
- Fetch: ignores non-GET and cross-origin requests (all Supabase Auth, REST, RPC and Storage traffic goes straight to the network and is never cached). Navigations are network-first; the cached HTML entry is used only when the network request throws (offline). Precached build files are served cache-first. Nothing is written to Cache Storage at runtime.
- The worker is served with `Cache-Control: no-cache` (generated `_headers`, `deploy/securityHeadersPlugin.ts`) and registered with `updateViaCache: 'none'`, production builds only.

## Updates
- `src/pwa/pwaState.ts` checks for a new worker hourly and when the app becomes visible. When one is waiting, `AppUpdateBanner` shows "An updated version of the conference app is available." with **Update now** and **Later**.
- Update now sends `SKIP_WAITING` and reloads once the new worker controls the page. It is refused while any unsaved or in-progress work is registered (`useUnsavedWork`: profile drafts, admin forms and uploads, registration import wizard); the banner then asks to save or discard first.
- A missing lazy-loaded chunk after a deployment (`vite:preloadError`) reloads the page once.
- Recovery if an update seems stuck or the app looks broken: close every tab and the installed app, then reopen (the waiting version activates); or reload the page in the browser. As a last resort, remove the site's data in the browser settings (this also signs out and removes saved offline information) or remove and reinstall the app.

## Rollback
Build with `VITE_SERVICE_WORKER=off`: `sw.js` becomes a worker that deletes the app caches and unregisters itself. Deploy that build through the normal `development` deployment. Removing the file alone is not enough, because browsers keep a registered worker.

## Installation guidance
`/c/:slug/install` (More > App and offline use): browser install button when the browser offers it (`beforeinstallprompt`), steps for iPhone/iPad Safari, other iOS browsers, Android Chrome, desktop Chrome/Edge and desktop Safari (`src/pwa/installPlatform.ts`, platform detection only for instructions), and a note when the app already runs standalone. Installing does not save conference information offline (see OFFLINE.md).

### Browser and device differences
- iPhone and iPad: installation only through Share > Add to Home Screen (Safari, and other browsers on recent iOS versions); there is no install prompt. The installed app has its own storage: Cloudflare Access (development site) and sign-in are needed again inside it, and offline information must be saved again there.
- Android Chrome and desktop Chrome/Edge: the app can offer an Install app button; otherwise use the browser menu. Storage is usually shared with the browser, but do not rely on it.
- Desktop Safari (macOS Sonoma or later): File > Add to Dock.
- Firefox: no installation on desktop; the site works normally in the browser.
- The manifest link uses `crossorigin="use-credentials"`: browsers otherwise fetch the manifest without cookies, Cloudflare Access redirects that request to its sign-in page, and Chrome reports "This app cannot be installed" (found in owner testing on Android, 2026-12-10).
- The development site stays behind Cloudflare Access. An installed app cannot open it without a valid Access session; offline launch shows only what was saved and does not establish Access authorization.

## Verification
- Unit: `src/pwa/pwa.test.ts` (manifest, icon sizes, precache list, worker rules, rollback worker, platform detection, update blocked by unsaved work).
- Browser: `scripts/pwa-browser-check.mjs` (Chromium, live build, intercepted Supabase): installability, controlled page, Cache Storage contents, offline launch, reconnect, update banner and cache replacement, standalone display.
- Phase 014 re-run (2026-12-10, OES build): 105 of 105 checks pass; the shell cache holds 20 same-origin build files including the OES manifest and icons.
- Content Security Policy: `scripts/perf-a11y-browser-check.mjs` serves the build with the generated `_headers`; the service worker, manifest, icons and fonts load without CSP violations (`worker-src 'self'`, `manifest-src 'self'`).

## Phase 014 service worker review
- No runtime caching, no caching of Supabase, signed URLs or private responses: unchanged and re-verified.
- Signed file links (15 minutes) are never cached by the worker; images loaded through them use normal browser HTTP caching for at most their `cacheControl` of 900 seconds.
- Update safety: refused while unsaved work exists; a missing chunk after deployment reloads once.
- Brand files are part of the precache and build id, so changing branding is a normal app update.
- Risk accepted: the worker serves the cached shell only when the network throws; a Cloudflare Access session expiry while online shows the Access sign-in page, which is expected on the development site.

## iPhone acceptance procedure
Owner acceptance 2026-12-11 (a tester's iPhone, Safari): the install page detected iPhone and showed the iPhone steps; Add to Home Screen worked; Cloudflare Access and sign-in worked as expected in the installed app. Offline save, cold launch in Airplane Mode and reconnect (steps 6 and 7) also worked as intended; the update banner was not reported separately.

Use an iPhone with a current iOS and Safari. Record iOS version and pass or fail per step.
1. Open https://development.oes-dev.pages.dev in Safari and pass Cloudflare Access. The OES favicon appears in the tab.
2. Open the conference, More > App and offline use: the iPhone steps are shown.
3. Share > Add to Home Screen: the proposed name is "Outdoor Economy Summit" (or "OES" where shortened) with the OES icon on a cream background. Add.
4. Open from the Home Screen: it opens standalone (no Safari address bar), passes Cloudflare Access again (separate storage), and shows the conference.
5. Sign in with an email code inside the installed app; My Agenda works.
6. More > App and offline use > Save for offline use. Turn on Airplane Mode, close the app fully (swipe away), reopen: the saved schedule and "You're offline" notice appear; My Agenda, Attendees and profile say they need a connection.
7. Turn Airplane Mode off; "Reconnect" (or reopening) returns to live information.
8. After the next deployment, reopen: the update banner appears; "Update now" reloads.
9. VoiceOver spot check (ACCESSIBILITY_REVIEW.md, iPhone section, steps 1 and 3).
10. Remove the app from the Home Screen; Safari's own data is unaffected.

## Android targeted regression (after Phase 014 deployment)
1. If the MeetCairn-branded development app is installed, open it and wait; confirm whether the name and icon update to OES (may take up to a day), or uninstall and reinstall.
2. Install from Chrome: the install prompt names "Outdoor Economy Summit" with the OES icon (maskable, not cropped).
3. Repeat Phase 013 offline steps 6 and 7 above.
4. Sign in: when a Turnstile site key is configured, the security check appears and the send button enables after it passes.
