# Branding

Phase 014. Two separate kinds of branding exist; do not confuse them.

| | Installed-application branding | Conference branding inside the app |
|---|---|---|
| What | Home-screen name, short name, icons, favicon, theme and splash colors | Conference name, colors, logo on Home and in the header |
| Where it lives | Packaged files in `branding/<brand>/`, chosen at build time with `VITE_INSTALL_BRAND` | Conference record: Admin > Settings (colors) and the logo upload |
| Who changes it | Trusted maintainer, through a deployment | Conference administrator, no deployment |
| Reaches installed apps | Only when the browser refreshes the installed app (see below) | Next time the app loads conference data |

## Supplied artwork
- Master: `branding/oes/source/oes-logo-california-master.png`, the owner's upload, byte-for-byte unmodified (2200 x 2200 PNG, RGB, SHA-256 `1c6e8e99b061d6282179c25e1f943cb627ee26f18d8ba0a94e13c770cb4e061a`). The Phase 014 specification named `outdoor_economy_summit_california (1).webp`; the file actually supplied is this PNG, treated as the source of truth.
- Content: California Outdoor Economy Summit wordmark, golden sun, forest-green mountains, teal waves, cream background (`#F9F1DC` measured; specification `#F9F1DD`).
- This artwork is not a brand standards document: no clear-space, minimum-size or color rules have been supplied.

## Derived assets
Regenerate with `python3 -I scripts/derive-oes-brand-assets.py` (Pillow). The script only crops, pads with the artwork's own background color and downsizes with Lanczos filtering; it never redraws or upscales and refuses to upscale.

| File | Use | Derivation |
|---|---|---|
| `branding/oes/logos/oes-logo-full-1200.png` / `.webp` | Full conference logo; suitable for the Admin > Settings logo upload | Whole artwork, 1200 x 1200 |
| `branding/oes/logos/oes-symbol.png`, `oes-symbol-640.png` | Compact landscape symbol (no wordmark) | Sun, mountains and waves cropped automatically above the wordmark, 4% margin |
| `branding/oes/icons/icon-192.png`, `icon-512.png` | Manifest icons (purpose any) | Symbol at 84% width on the cream background |
| `branding/oes/icons/icon-maskable-512.png` | Maskable icon | Symbol at 62% width: fully inside the central 80% safe circle |
| `branding/oes/icons/apple-touch-icon.png` | iOS home screen (180 px) | Symbol at 80% width |
| `branding/oes/icons/favicon-32.png`, `favicon.ico` (16/32/48) | Browser tab | Symbol at 94% width |

The wordmark is not used in icons: it is illegible at those sizes. Icons were inspected at actual size and with a circular mask (maskable). The MeetCairn platform icons stay in `branding/meetcairn/` for other deployments.

## Selecting a brand
- `VITE_INSTALL_BRAND=oes` or `meetcairn` (default). The hosted `development` branch builds `oes` (vite.config.ts). A production build must set it explicitly; since Phase 015A a Cloudflare Pages build of any other branch fails without it (`deploy/releaseGuard.ts`, RELEASE_CANDIDATE.md).
- `pwa/installBrandPlugin.ts` generates `manifest.webmanifest`, emits the brand's icons to `/icons/` and fills the brand placeholders in `index.html` (title, description, theme color, favicon, Apple title).
- Unchanged for every brand: manifest `id` `/`, `start_url` `/`, `scope` `/`, standalone display, the service worker scope, and the credentialed manifest link (`crossorigin="use-credentials"`, the Phase 013 Cloudflare Access fix).
- OES: name **Outdoor Economy Summit**, short name **OES**, theme `#2E5445` (forest green), background `#F9F1DC` (artwork cream).
- New brand: add `branding/<id>/brand.json` and `icons/` with the same file names, run `npm run check` (tests verify sizes and fields).

## Replacing the icons
Replace the master (keep the file name, record the new SHA-256 here), run the derivation script, inspect the icons at actual size, `npm run check`, deploy. Changing icons changes the service worker build id, so the app shell updates.

Installed apps: Android Chrome checks the manifest periodically (typically within about a day of opening the app) and updates the name and icons, sometimes after a confirmation prompt; it can take longer. iOS keeps the name and icon from installation time: remove the app and add it again. Desktop Chrome/Edge update like Android. Observed behavior on the owner's Android device after this change is recorded in COMPLETION_REPORT_PHASE_014.md once tested.

## Conference colors (in-app)
The conference record carries the in-app palette (Admin > Settings). Since Phase 014 the settings form rejects primary and secondary colors below 4.5:1 against white and background or subtle colors too dark for secondary text. Recommended OES values, derived from the artwork and contrast-checked:

| Setting | Value | Check |
|---|---|---|
| Primary | `#2E5445` forest green | 8.5:1 with white text |
| Secondary | `#3F6E53` (darker mountain green; `#4C8363` is only 4.4:1) | 5.9:1 on white |
| Accent | `#F5AC2C` golden sun | decorative only; dark text on it 8.1:1 |
| Subtle | `#E3EFE8` (light coastal teal) | primary text on it 7.2:1 |
| Background | `#F9F1DD` warm cream | body text 13.9:1, secondary text 5.3:1 |

Coastal teal `#81BDA9` (2.2:1) and golden sun (1.9:1) never carry text. Focus indicators keep the app's blue `#1A5FB4` (5.6:1 on cream). Inter stays the typeface.
