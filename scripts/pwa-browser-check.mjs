// Phase 013 real-browser check: installability, service worker, Cache Storage,
// offline cold launch, reconnection, app update and saved-data privacy.
// Usage: build live into /tmp/browser/dist (VITE_APP_MODE=live, dev Supabase URL,
// any publishable key), then node scripts/pwa-browser-check.mjs [distDir].
// Serves the build itself on :4174 with an SPA fallback, the Pages /index.html redirect and an Access-style cookie requirement; all Supabase requests are
// intercepted with fictional data (no real Supabase request is made).
// Screenshots go to /tmp/browser/pwa-shots.
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync, writeFileSync, existsSync, mkdirSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'
const { chromium } = createRequire(import.meta.url)('playwright')

const dist = process.argv[2] ?? '/tmp/browser/dist'
const port = 4174
const base = `http://localhost:${port}`
const ref = 'njrhqkhmeipbuqptesyx'
const ts = '2026-12-01T00:00:00Z'
const shots = '/tmp/browser/pwa-shots'
mkdirSync(shots, { recursive: true })

// ------------------------------------------------------------------ static host
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2', '.json': 'application/json', '.txt': 'text/plain' }
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, base).pathname)
  // Like Cloudflare Access: every request needs the Access cookie, otherwise a redirect to sign-in.
  if (!(req.headers.cookie ?? '').includes('CF_Authorization=')) {
    res.writeHead(302, { location: 'https://example.cloudflareaccess.com/cdn-cgi/access/login' })
    return res.end()
  }
  // Like Cloudflare Pages: /index.html redirects to /.
  if (path === '/index.html') {
    res.writeHead(308, { location: '/' })
    return res.end()
  }
  let file = join(dist, path)
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html')
  const headers = { 'content-type': types[extname(file)] ?? 'application/octet-stream' }
  if (path === '/sw.js' || path === '/manifest.webmanifest') headers['cache-control'] = 'no-cache'
  res.writeHead(200, headers)
  res.end(readFileSync(file))
})
await new Promise((resolve) => server.listen(port, resolve))

// ------------------------------------------------------------------ fictional data
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const now = Math.floor(Date.now() / 1000)
const PRIVATE_EMAIL = 'casey.private@example.test'
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'user-1', email: PRIVATE_EMAIL, role: 'authenticated', aal: 'aal1', exp: now + 3600, session_id: 's1' })}.sig`
const user = { id: 'user-1', email: PRIVATE_EMAIL, aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, factors: [] }
const session = { access_token: jwt, refresh_token: 'r', expires_at: now + 3600, expires_in: 3600, token_type: 'bearer', user }
const conf = { id: 'conf-1', organization_id: 'org-1', slug: 'oes2027', name: 'Fictional Mountain Conference 2027', short_name: 'Fictional Conference', year: 2027, description: null, location: 'Example City', time_zone: 'America/Los_Angeles', start_date: '2027-10-05', end_date: '2027-10-07', logo_url: null, logo_asset_id: 'asset-logo', registration_links: [], directory_open: true, primary_color: '#173C34', secondary_color: '#286052', accent_color: '#D5A052', subtle_color: '#DCE9DF', background_color: '#F7F8F4', welcome_message: 'Welcome.', registration_url: null, contact_name: null, contact_email: null, evaluation_url: null, status: 'published', published_at: ts, created_at: ts, updated_at: ts }
const tables = {
  conferences: [conf],
  conference_days: [{ id: 'day-1', conference_id: 'conf-1', date: '2027-10-05', day_number: 1, title: 'Opening day', description: null, status: 'published', created_at: ts, updated_at: ts }],
  session_types: [{ id: 'type-1', conference_id: 'conf-1', name: 'Keynote', description: null, display_order: 1, status: 'published', created_at: ts, updated_at: ts }],
  tracks: [],
  venues: [{ id: 'venue-1', conference_id: 'conf-1', name: 'Example Hall', description: null, display_order: 1, status: 'published', address: '1 Example Way', city: 'Example City', region: null, postal_code: null, country: null, latitude: null, longitude: null, map_url: null, accessibility_notes: 'Step-free entrance.', parking_notes: null, created_at: ts, updated_at: ts }],
  rooms: [{ id: 'room-1', conference_id: 'conf-1', venue_id: 'venue-1', name: 'Main Room', description: null, accessibility_notes: null, capacity: 200, display_order: 1, status: 'published', created_at: ts, updated_at: ts }],
  speakers: [{ id: 'spk-1', conference_id: 'conf-1', first_name: 'Morgan', last_name: 'Example', professional_title: 'Director', organization: 'Example Collaborative', biography: 'Fictional speaker.', photo_url: null, photo_asset_id: 'asset-photo', website_url: null, linkedin_url: null, featured: true, status: 'published', created_at: ts, updated_at: ts }],
  sessions: [{ id: 'ses-1', conference_id: 'conf-1', day_id: 'day-1', type_id: 'type-1', track_id: null, room_id: 'room-1', title: 'Opening keynote', short_description: null, description: 'Fictional keynote.', start_at: '2027-10-05T16:30:00+00:00', end_at: '2027-10-05T17:15:00+00:00', notice: null, status: 'published', schedule_status: 'scheduled', featured: true, display_order: 1, created_at: ts, updated_at: ts }],
  session_speakers: [{ conference_id: 'conf-1', session_id: 'ses-1', speaker_id: 'spk-1', display_order: 0, optional_role: null, created_at: ts }],
  announcements: [{ id: 'ann-1', conference_id: 'conf-1', title: 'Shuttle times', message: 'Shuttles leave every 20 minutes.', priority: 'urgent', status: 'published', published_at: ts, expires_at: null, created_at: ts, updated_at: ts }],
  resources: [{ id: 'res-1', conference_id: 'conf-1', title: 'Program', description: null, kind: 'document', url: null, asset_id: 'asset-doc', status: 'published', availability_status: 'available', display_order: 1, created_at: ts, updated_at: ts }],
  sponsors: [],
  information_items: [],
  conference_assets: [
    { id: 'asset-logo', conference_id: 'conf-1', storage_path: 'conf-1/logo.png', status: 'ready' },
    { id: 'asset-photo', conference_id: 'conf-1', storage_path: 'conf-1/photo.jpg', status: 'ready' },
    { id: 'asset-doc', conference_id: 'conf-1', storage_path: 'conf-1/program.pdf', status: 'ready' },
  ],
  attendee_profiles: [{ id: 'p-1', conference_id: 'conf-1', user_id: 'user-1', first_name: 'Casey', last_name: 'Private', organization: null, professional_title: null, biography: null, interests: [], photo_url: null, website_url: null, linkedin_url: null, public_email: PRIVATE_EMAIL, show_public_email: true, directory_opt_in: true, created_at: ts, updated_at: ts }],
  attendee_directory: [{ attendee_profile_id: 'p-2', conference_id: 'conf-1', user_id: 'user-2', first_name: 'Avery', last_name: 'Listed', organization: null, professional_title: null, biography: null, interests: [], photo_url: null, website_url: null, linkedin_url: null, public_email: 'avery.listed@example.test', speaker_id: 'spk-1', updated_at: ts }],
  agenda_entries: [{ conference_id: 'conf-1', user_id: 'user-1', session_id: 'ses-1', added_at: ts }],
}

let offline = false
const supabaseRequests = []
async function intercept(context) {
  await context.route(`https://${ref}.supabase.co/**`, async (route) => {
    if (offline) return route.abort('internetdisconnected')
    const req = route.request()
    const path = new URL(req.url()).pathname
    supabaseRequests.push(`${req.method()} ${path} ${req.headers()['authorization'] ? 'auth' : ''}`)
    if (path.startsWith('/auth/v1/')) return route.fulfill({ json: path.includes('/user') ? user : {} })
    if (path.startsWith('/rest/v1/rpc/')) {
      const name = path.split('/').pop()
      if (name === 'verify_conference_membership') return route.fulfill({ json: 'verified' })
      if (name === 'my_speaker_link') return route.fulfill({ json: { speaker_id: 'spk-1', published: true, directory_disclosure: false } })
      return route.fulfill({ json: null })
    }
    if (path.startsWith('/rest/v1/')) {
      const rows = tables[path.split('/').pop()] ?? []
      if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'access-control-expose-headers': 'content-range', 'content-range': `0-0/${rows.length}` }, body: '' })
      const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      return route.fulfill({ json: single ? (rows[0] ?? null) : rows })
    }
    if (path.startsWith('/storage/v1/object/sign') && req.method() === 'GET') return route.fulfill({ contentType: 'image/png', body: readFileSync(join(dist, 'icons/icon-192.png')) })
    if (path.startsWith('/storage/v1/object/sign')) {
      const body = req.postDataJSON() ?? {}
      return route.fulfill({ json: (body.paths ?? []).map((p) => ({ path: p, signedURL: `/object/sign/conference-assets/${p}?token=SIGNED`, error: null })) })
    }
    return route.fulfill({ status: 404, body: '' })
  })
}

// ------------------------------------------------------------------ helpers
const results = []
const problems = []
const check = (ok, label) => (ok ? results.push(`PASS ${label}`) : problems.push(`FAIL ${label}`))
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
async function axe(page, label) {
  await page.addScriptTag({ content: axeSource })
  const v = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((x) => x.id))
  check(v.length === 0, `${label}: axe ${v.join(', ') || 'no violations'}`)
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  check(overflow <= 1, `${label}: no horizontal overflow (${overflow}px)`)
}
const cacheContents = (page) =>
  page.evaluate(async () => {
    const out = {}
    for (const name of await caches.keys()) out[name] = (await (await caches.open(name)).keys()).map((r) => r.url)
    return out
  })
const savedSnapshots = (page) =>
  page.evaluate(
    () =>
      new Promise((resolve) => {
        const open = indexedDB.open('conferenceapp:offline:live')
        open.onsuccess = () => {
          const db = open.result
          if (!db.objectStoreNames.contains('snapshots')) return resolve({ keys: [], json: '' })
          const store = db.transaction('snapshots').objectStore('snapshots')
          const keys = store.getAllKeys()
          const all = store.getAll()
          all.onsuccess = () => resolve({ keys: keys.result, json: JSON.stringify(all.result) })
        }
      }),
  )
const swState = (page) => page.evaluate(async () => ({ controlled: Boolean(navigator.serviceWorker.controller), scope: (await navigator.serviceWorker.getRegistration())?.scope ?? null }))
const text = (page) => page.evaluate(() => document.body.innerText)

// ------------------------------------------------------------------ run
const browser = await chromium.launch()
for (const [label, viewport] of [['phone', { width: 390, height: 844 }], ['desktop', { width: 1280, height: 900 }]]) {
  offline = false
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  await context.addCookies([{ name: 'CF_Authorization', value: 'test', domain: 'localhost', path: '/', httpOnly: true, secure: false, sameSite: 'Lax' }])
  await intercept(context)
  context.on('requestfailed', (r) => r.url().includes('supabase.co') && !offline && problems.push(`${label}: request failed ${r.method()} ${new URL(r.url()).pathname} ${r.failure()?.errorText}`))
  const page = await context.newPage()
  page.on('pageerror', (e) => problems.push(`${label}: page error ${e.message}`))
  const L = (s) => `${label} ${s}`

  // 1. First visit: manifest, installability, service worker, precache.
  await page.goto(`${base}/c/oes2027`)
  await page.waitForSelector('main h1')
  await page.evaluate(() => navigator.serviceWorker.ready)
  await page.reload()
  await page.waitForSelector('main h1')
  const sw = await swState(page)
  check(sw.controlled && sw.scope === `${base}/`, L(`service worker controls the page, scope ${sw.scope}`))
  const cdp = await context.newCDPSession(page)
  const manifest = await cdp.send('Page.getAppManifest')
  check(manifest.errors.length === 0 && manifest.url.endsWith('/manifest.webmanifest'), L(`manifest parsed without errors`))
  const installability = await cdp.send('Page.getInstallabilityErrors')
  check(installability.installabilityErrors.length === 0, L(`installable (${installability.installabilityErrors.map((e) => e.errorId).join(', ') || 'no installability errors'})`))
  let cache = await cacheContents(page)
  const names = Object.keys(cache)
  const urls = names.flatMap((n) => cache[n])
  check(names.length === 1 && /^conferenceapp-shell-[0-9a-f]{16}$/.test(names[0]), L(`one versioned shell cache: ${names.join(', ')}`))
  check(urls.every((u) => u.startsWith(base)) && urls.includes(`${base}/`), L(`shell cache holds ${urls.length} same-origin build files only`))
  const initialCacheName = names[0]

  // 2. Signed-in browsing of private features: nothing private is cached or saved.
  await context.addInitScript(([key, value]) => localStorage.setItem(key, value), [`sb-${ref}-auth-token`, JSON.stringify(session)])
  for (const path of ['profile', 'attendees', 'my-agenda', 'my-presentations']) {
    await page.goto(`${base}/c/oes2027/${path}`)
    await page.waitForSelector('main h1')
    await page.waitForTimeout(500)
  }
  check((await text(page)).includes('Opening keynote'), L('My Presentations lists the linked speaker session'))
  await page.screenshot({ path: `${shots}/${label}_my-presentations.png`, fullPage: true })
  await axe(page, L('my-presentations'))
  cache = await cacheContents(page)
  const after = Object.values(cache).flat()
  check(after.length === urls.length && after.every((u) => u.startsWith(base)), L('no Supabase, private or runtime responses in Cache Storage after signed-in browsing'))

  // 3. Save for offline use.
  await page.goto(`${base}/c/oes2027/offline`)
  await page.getByRole('button', { name: 'Save for offline use' }).click()
  await page.getByText(/Saved\. You can now browse/).waitFor()
  await page.screenshot({ path: `${shots}/${label}_offline-page-saved.png`, fullPage: true })
  await axe(page, L('offline page'))
  const saved = await savedSnapshots(page)
  check(saved.keys.length === 1 && saved.keys[0] === 'oes2027', L(`one saved snapshot, keyed by conference: ${saved.keys.join(', ')}`))
  check(saved.json.includes('Opening keynote'), L('snapshot holds the public schedule'))
  for (const secret of [PRIVATE_EMAIL, 'avery.listed', 'Casey', 'token=', 'SIGNED', 'storage/v1', 'access_token', 'user-1'])
    check(!saved.json.includes(secret), L(`snapshot does not contain "${secret}"`))
  const storageKeys = await page.evaluate(() => Object.keys(localStorage))
  check(!storageKeys.some((k) => /offline|snapshot/i.test(k)), L(`no offline data in localStorage (${storageKeys.join(', ')})`))

  // 4. Cold launch without a connection.
  offline = true
  await context.setOffline(true)
  await page.close()
  const cold = await context.newPage()
  cold.on('pageerror', (e) => problems.push(`${label}: page error ${e.message}`))
  await cold.goto(`${base}/c/oes2027/schedule`)
  await cold.getByRole('heading', { name: "You're offline" }).waitFor({ timeout: 15000 })
  check((await text(cold)).includes('Opening keynote'), L('offline cold launch shows the saved schedule'))
  check((await text(cold)).includes('Showing conference information saved on'), L('offline banner shows the saved time'))
  check((await cold.getByRole('button', { name: /Add to My Agenda/ }).count()) === 0, L('no agenda changes offered while offline'))
  await cold.screenshot({ path: `${shots}/${label}_offline-schedule.png`, fullPage: true })
  await axe(cold, L('offline schedule'))
  for (const path of ['sessions/ses-1', 'speakers/spk-1', 'announcements', 'info', 'venues']) {
    await cold.goto(`${base}/c/oes2027/${path}`)
    await cold.waitForSelector('main h1', { timeout: 15000 }).catch(() => problems.push(L(`offline ${path}: no heading`)))
    check(!(await text(cold)).includes("isn't available offline"), L(`offline ${path} renders from saved data`))
  }
  for (const path of ['my-agenda', 'attendees', 'profile', 'my-presentations']) {
    await cold.goto(`${base}/c/oes2027/${path}`)
    await cold.getByText('This needs an internet connection').waitFor({ timeout: 15000 }).catch(() => {})
    const body = await text(cold)
    check(body.includes('This needs an internet connection') && !body.includes('Avery') && !body.includes(PRIVATE_EMAIL), L(`offline ${path} requires a connection and shows no private data`))
  }
  await cold.goto(`${base}/c/oes2027/attendees`)
  await cold.getByText('This needs an internet connection').waitFor()
  await cold.screenshot({ path: `${shots}/${label}_offline-online-required.png`, fullPage: true })
  await axe(cold, L('offline online-required'))

  // 5. Reconnect.
  await cold.goto(`${base}/c/oes2027/schedule`)
  await cold.getByRole('heading', { name: "You're offline" }).waitFor()
  // Trying while still offline keeps the saved information and the notice.
  await cold.getByRole('button', { name: 'Try to reconnect' }).click()
  await cold.waitForTimeout(1500)
  check((await cold.getByRole('heading', { name: "You're offline" }).count()) === 1 && (await text(cold)).includes('Opening keynote'), L('a failed reconnect keeps the saved information and notice'))
  offline = false
  await context.setOffline(false)
  // The browser's online event triggers a retry; no reload is needed.
  await cold.getByRole('heading', { name: "You're offline" }).waitFor({ state: 'detached', timeout: 15000 }).catch(() => {})
  check((await cold.getByRole('heading', { name: "You're offline" }).count()) === 0, L('reconnecting returns to live information'))

  // 6. Without a saved copy, offline launch explains what is missing.
  await cold.goto(`${base}/c/oes2027/offline`)
  await cold.getByRole('button', { name: 'Remove saved information' }).click()
  await cold.getByRole('button', { name: 'Remove', exact: true }).click()
  await cold.getByText(/Removed\. Your account/).waitFor()
  check((await savedSnapshots(cold)).keys.length === 0, L('removing deletes the saved snapshot'))
  offline = true
  await context.setOffline(true)
  await cold.goto(`${base}/c/oes2027/schedule`)
  await cold.getByText("Conference information isn't available offline yet.", { exact: false }).waitFor({ timeout: 15000 }).catch(() => {})
  check((await text(cold)).includes("isn't available offline yet"), L('offline launch without a saved copy explains it'))
  await cold.screenshot({ path: `${shots}/${label}_offline-unavailable.png`, fullPage: true })
  await axe(cold, L('offline unavailable'))
  offline = false
  await context.setOffline(false)

  // 7. Install page and standalone display.
  await cold.goto(`${base}/c/oes2027/install`)
  await cold.waitForSelector('main h1')
  await cold.screenshot({ path: `${shots}/${label}_install.png`, fullPage: true })
  await axe(cold, L('install page'))
  // Chromium cannot emulate display-mode through CDP: simulate the standalone media query.
  const standalonePage = await context.newPage()
  await standalonePage.addInitScript(() => {
    const original = window.matchMedia.bind(window)
    window.matchMedia = (q) => (q.includes('display-mode: standalone') ? { ...original(q), matches: true, media: q } : original(q))
  })
  await standalonePage.goto(`${base}/c/oes2027/install`)
  await standalonePage.waitForSelector('main h1')
  check((await text(standalonePage)).includes('using the installed app'), L('standalone display (simulated media query) shown on the install page'))
  await standalonePage.goto(`${base}/c/oes2027/more`)
  await standalonePage.waitForSelector('main h1')
  check((await text(standalonePage)).includes('You are using the installed app'), L('standalone display shown in More'))
  await standalonePage.screenshot({ path: `${shots}/${label}_more-standalone.png`, fullPage: true })
  await axe(standalonePage, L('more page'))
  await standalonePage.close()

  // 8. App update: a new service worker version waits until the person chooses.
  if (label === 'phone') {
    const swPath = join(dist, 'sw.js')
    const original = readFileSync(swPath, 'utf8')
    writeFileSync(swPath, original.replace(/const BUILD_ID = "([0-9a-f]{16})"/, (_m, id) => `const BUILD_ID = "${[...id].reverse().join('')}"`))
    const up = await context.newPage()
    await up.goto(`${base}/c/oes2027/schedule`)
    await up.waitForSelector('main h1')
    await up.evaluate(async () => (await navigator.serviceWorker.getRegistration()).update())
    await up.getByText('An updated version of the conference app is available.').waitFor({ timeout: 15000 })
    check(true, L('update banner appears when a new version is waiting'))
    await up.screenshot({ path: `${shots}/${label}_update-banner.png` })
    await axe(up, L('update banner'))
    const reloaded = up.waitForEvent('load')
    await up.getByRole('button', { name: 'Update now' }).click()
    await reloaded
    await up.waitForSelector('main h1')
    const names2 = Object.keys(await cacheContents(up))
    check(names2.length === 1 && names2[0] !== initialCacheName, L(`update replaced the shell cache (${names2.join(', ')})`))
    writeFileSync(swPath, original)
    await up.close()
  }
  await context.close()
}
await browser.close()
server.close()
const unexpected = supabaseRequests.filter((r) => !/\/(rest|auth|storage)\/v1\//.test(r))
check(unexpected.length === 0, 'only Supabase REST, Auth and Storage endpoints were requested')
console.log(results.join('\n'))
console.log(problems.length ? `\n${problems.length} problem(s):\n${problems.join('\n')}` : '\nNo problems found')
