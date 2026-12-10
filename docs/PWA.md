# Installable app (PWA)

Phase 013. MeetCairn can be installed from the browser on phones, tablets and desktops. There is no app store package and no push notifications.

## Identity
- `public/manifest.webmanifest`: `id` and `start_url` `/`, `scope` `/`, `display: standalone`, name and short name **MeetCairn** (platform brand; the conference brand stays inside the app), theme `#1f4d3a`, background `#f7f8f6`.
- `start_url` `/` redirects to the current default conference (`appConfig.demoConferenceSlug`), so an installed app never pins a past conference.
- The installed app is **MeetCairn** (the platform), opening the configured conference; the conference keeps its own name, colors and uploaded logo inside the app. One installation and one service worker serve every conference route; there is no per-conference installation.
- Icons: `icons/icon-192.png`, `icons/icon-512.png` (purpose any), `icons/icon-maskable-512.png` (maskable, safe zone), `icons/icon.svg`, and `icons/apple-touch-icon.png` (180 px, linked from `index.html` with `apple-mobile-web-app-title`). They are the existing provisional artwork; the official OES logo has not been supplied and was not recreated.

### Replacing the icons
Installation icons are packaged files in `public/icons/`, separate from the conference logo uploaded in Settings (which only appears inside the app). To replace them when approved artwork exists: export the same file names and sizes (maskable artwork inside the central 80% safe zone), keep the manifest entries, run `npm run check` (the tests verify sizes), and deploy. Browsers pick up new icons on their own schedule; iOS keeps the icon from installation time until the app is removed and added again. Uploading a new conference logo never changes installed icons.

## Service worker
Custom worker, no Workbox or `vite-plugin-pwa` (DECISIONS 110).
- Template `pwa/service-worker.js`; `pwa/serviceWorkerPlugin.ts` emits `dist/sw.js` after Vite's HTML plugin, with an explicit precache list: the HTML entry (cached as `/`, because Cloudflare Pages redirects `/index.html` to `/` and redirects are refused), hashed `assets/*.js|css|woff2` of this build, the manifest and icons. Source maps, images and anything else are not precached. Build id: hash of the file list and the public shell files' content; cache name `conferenceapp-shell-<build id>`.
- Install: fetches each file with `cache: 'reload'`, `credentials: 'same-origin'`, `redirect: 'error'`; refuses error responses, redirects, opaque responses, and HTML returned for a non-HTML asset (for example a Cloudflare Access sign-in page). A failed precache fails the install, and the previous version keeps running.
- Activate: deletes older `conferenceapp-shell-*` caches, then `clients.claim()`.
- Fetch: ignores non-GET and cross-origin requests (all Supabase Auth, REST, RPC and Storage traffic goes straight to the network and is never cached). Navigations are network-first; the cached HTML entry is used only when the network request throws (offline). Precached build files are served cache-first. Nothing is written to Cache Storage at runtime.
- The worker is served with `Cache-Control: no-cache` (`public/_headers`) and registered with `updateViaCache: 'none'`, production builds only.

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
- iPhone and iPad: installation only through Share > Add to Home Screen (Safari, and other browsers on recent iOS versions); there is no install prompt. The installed app has its own storage: Cloudflare Access (development site) and MeetCairn sign-in are needed again inside it, and offline information must be saved again there.
- Android Chrome and desktop Chrome/Edge: the app can offer an Install app button; otherwise use the browser menu. Storage is usually shared with the browser, but do not rely on it.
- Desktop Safari (macOS Sonoma or later): File > Add to Dock.
- Firefox: no installation on desktop; the site works normally in the browser.
- The manifest link uses `crossorigin="use-credentials"`: browsers otherwise fetch the manifest without cookies, Cloudflare Access redirects that request to its sign-in page, and Chrome reports "This app cannot be installed" (found in owner testing on Android, 2026-12-10).
- The development site stays behind Cloudflare Access. An installed app cannot open it without a valid Access session; offline launch shows only what was saved and does not establish Access authorization.

## Verification
- Unit: `src/pwa/pwa.test.ts` (manifest, icon sizes, precache list, worker rules, rollback worker, platform detection, update blocked by unsaved work).
- Browser: `scripts/pwa-browser-check.mjs` (Chromium, live build, intercepted Supabase): installability, controlled page, Cache Storage contents, offline launch, reconnect, update banner and cache replacement, standalone display.
