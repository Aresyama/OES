// Phase 015A.1 real-browser check: Saved People and private notes in Chromium,
// using the generated _headers (CSP) as Cloudflare Pages would apply them.
// Save with the star (mouse and keyboard), add and search a note, profile page,
// axe at phone and desktop widths, 200% text, no horizontal overflow, then
// inspect localStorage, sessionStorage, IndexedDB and CacheStorage for saved
// people or note text, and confirm an offline cold launch shows none of it.
// Usage:
//   VITE_APP_MODE=live VITE_INSTALL_BRAND=oes VITE_SUPABASE_URL=https://njrhqkhmeipbuqptesyx.supabase.co \
//   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_example npx vite build --outDir /tmp/sp/dist
//   node scripts/saved-people-browser-check.mjs /tmp/sp/dist
// Every Supabase request is intercepted with fictional data; nothing reaches Supabase.
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'
const { chromium } = createRequire(import.meta.url)('playwright')

const dist = process.argv[2] ?? '/tmp/sp/dist'
const port = 4176
const base = `http://localhost:${port}`
const ref = 'njrhqkhmeipbuqptesyx'
const ts = '2026-12-01T00:00:00Z'
const CANARY = 'Fictional canary note about trail grants'

// ------------------------------------------------------------------ static host applying _headers (Pages-style)
function parseHeaders(file) {
  const rules = []
  let current = null
  for (const line of readFileSync(file, 'utf8').split('\n')) {
    if (!line.trim() || line.trim().startsWith('#')) continue
    if (!/^\s/.test(line)) rules.push((current = { pattern: line.trim(), headers: {} }))
    else if (current) {
      const i = line.indexOf(':')
      current.headers[line.slice(0, i).trim().toLowerCase()] = line.slice(i + 1).trim()
    }
  }
  return rules
}
const headerRules = parseHeaders(join(dist, '_headers'))
const matches = (pattern, path) => (pattern.endsWith('*') ? path.startsWith(pattern.slice(0, -1)) : pattern === path)
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2' }
const server = createServer((req, res) => {
  const path = decodeURIComponent(new URL(req.url, base).pathname)
  if (path === '/index.html') {
    res.writeHead(308, { location: '/' })
    return res.end()
  }
  let file = join(dist, path)
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html')
  const headers = { 'content-type': types[extname(file)] ?? 'application/octet-stream' }
  for (const rule of headerRules) if (matches(rule.pattern, path)) Object.assign(headers, rule.headers)
  delete headers['strict-transport-security']
  headers['content-security-policy'] = (headers['content-security-policy'] ?? '').replace(/;\s*upgrade-insecure-requests/, '')
  res.writeHead(200, headers)
  res.end(readFileSync(file))
})
await new Promise((resolve) => server.listen(port, resolve))

// ------------------------------------------------------------------ fictional fixture and Saved People functions
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const now = Math.floor(Date.now() / 1000)
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'user-1', email: 'casey@example.test', role: 'authenticated', aal: 'aal1', exp: now + 3600, session_id: 's1' })}.sig`
const user = { id: 'user-1', email: 'casey@example.test', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, factors: [] }
const session = { access_token: jwt, refresh_token: 'r', expires_at: now + 3600, expires_in: 3600, token_type: 'bearer', user }
const conf = { id: 'conf-1', organization_id: 'org-1', slug: 'oes2027', name: 'Fictional Mountain Conference 2027', short_name: 'Fictional Conference', year: 2027, description: null, location: 'Example City', time_zone: 'America/Los_Angeles', start_date: '2027-06-09', end_date: '2027-06-11', logo_url: null, logo_asset_id: null, registration_links: [], directory_open: true, primary_color: '#2E5445', secondary_color: '#3F6E53', accent_color: '#F5AC2C', subtle_color: '#E3EFE8', background_color: '#F9F1DD', welcome_message: 'Welcome.', registration_url: null, contact_name: null, contact_email: null, evaluation_url: null, status: 'published', published_at: ts, created_at: ts, updated_at: ts }
const pid = (i) => `00000000-0000-4000-8000-${String(i).padStart(12, '0')}`
const names = [['Alex', 'Rivera', 'Coastal Trails Alliance'], ['Blake', 'Chen', 'Example Outfitters'], ['Dana', 'Okafor', 'River Restoration Network'], ['Emery', 'Walsh', 'Example Parks Foundation']]
const tables = {
  conferences: [conf],
  conference_days: [{ id: 'day-1', conference_id: 'conf-1', date: '2027-06-09', day_number: 1, title: 'Day 1', description: null, status: 'published', created_at: ts, updated_at: ts }],
  session_types: [], tracks: [], venues: [], rooms: [], speakers: [], sessions: [], session_speakers: [], announcements: [], resources: [], sponsors: [], information_items: [], conference_assets: [], agenda_entries: [],
  attendee_profiles: [{ id: pid(1), conference_id: 'conf-1', user_id: 'user-1', first_name: 'Casey', last_name: 'Example', organization: null, professional_title: null, biography: null, interests: [], photo_url: null, website_url: null, linkedin_url: null, public_email: null, show_public_email: false, directory_opt_in: false, created_at: ts, updated_at: ts }],
  attendee_directory: names.map(([first, last, org], i) => ({ attendee_profile_id: pid(i + 2), conference_id: 'conf-1', first_name: first, last_name: last, organization: org, professional_title: 'Coordinator', biography: 'A fictional attendee.', interests: ['Trails'], photo_url: null, website_url: null, linkedin_url: null, public_email: i === 0 ? 'alex.contact@example.test' : null, speaker_id: null, updated_at: ts })),
}
const saved = new Map()
const out = (s) => ({ attendee_profile_id: s.id, note: s.note, note_version: s.version, saved_at: ts, updated_at: ts })
function rpc(name, args) {
  const visible = (id) => tables.attendee_directory.some((d) => d.attendee_profile_id === id)
  switch (name) {
    case 'verify_conference_membership':
      return 'verified'
    case 'list_saved_contacts':
      return [...saved.values()].filter((s) => visible(s.id)).map(out)
    case 'save_contact': {
      const entry = saved.get(args.p_attendee_profile_id) ?? { id: args.p_attendee_profile_id, note: null, version: 0 }
      saved.set(entry.id, entry)
      return [out(entry)]
    }
    case 'remove_saved_contact':
      return saved.delete(args.p_attendee_profile_id)
    case 'set_saved_contact_note': {
      const entry = saved.get(args.p_attendee_profile_id)
      const note = String(args.p_note).trim()
      Object.assign(entry, { note: note || null, version: entry.version + 1 })
      return [out(entry)]
    }
    default:
      return null
  }
}
const rpcLog = []
async function intercept(context) {
  await context.route(`https://${ref}.supabase.co/**`, async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    if (path.startsWith('/auth/v1/')) return route.fulfill({ json: path.includes('/user') ? user : {} })
    if (path.startsWith('/rest/v1/rpc/')) {
      const name = path.split('/').pop()
      const args = req.postData() ? JSON.parse(req.postData()) : {}
      rpcLog.push(name)
      return route.fulfill({ json: rpc(name, args) })
    }
    if (path.startsWith('/rest/v1/')) {
      const rows = tables[path.split('/').pop()] ?? []
      const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      return route.fulfill({ json: single ? (rows[0] ?? null) : rows })
    }
    return route.fulfill({ status: 404, body: '' })
  })
}

// ------------------------------------------------------------------ helpers
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
const problems = []
const passed = []
const check = (label, ok, detail = '') => (ok ? passed.push(label) : problems.push(`${label}${detail ? `: ${detail}` : ''}`))
async function audit(page, label, scope = 'document') {
  await page.evaluate(axeSource)
  const violations = await page.evaluate(async () =>
    (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}(${v.nodes.length})`),
  )
  check(`${label}: no axe violations`, violations.length === 0, violations.join(', '))
  if (violations.length) {
    const nodes = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag22aa'] })).violations.flatMap((v) => v.nodes.map((n) => `${v.id}: ${n.html.slice(0, 160)}`)))
    console.log(nodes.join('\n'))
  }
  const overflow = await page.evaluate((scope) => {
    if (scope === 'document') return document.documentElement.scrollWidth - window.innerWidth
    // Main content only: the bottom navigation's fixed-size pills are outside this feature.
    return Math.max(0, ...[...document.querySelectorAll('main *')].map((e) => e.getBoundingClientRect().right - window.innerWidth))
  }, scope)
  check(`${label}: no horizontal overflow`, overflow <= 1, `${overflow}px`)
  if (overflow > 1) {
    const wide = await page.evaluate(() => [...document.querySelectorAll('body *')].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && !(e.parentElement && e.parentElement.getBoundingClientRect().right > window.innerWidth + 1)).slice(0, 5).map((e) => `${e.tagName}.${e.className.toString().slice(0, 60)} "${e.textContent.slice(0, 40)}"`))
    console.log(wide.join('\n'))
  }
}
async function storageDump(page) {
  return page.evaluate(async () => {
    const parts = [JSON.stringify({ ...localStorage }), JSON.stringify({ ...sessionStorage })]
    for (const info of (await indexedDB.databases?.()) ?? []) {
      const db = await new Promise((resolve, reject) => {
        const r = indexedDB.open(info.name)
        r.onsuccess = () => resolve(r.result)
        r.onerror = () => reject(r.error)
      })
      for (const store of db.objectStoreNames) {
        const rows = await new Promise((resolve) => {
          const r = db.transaction(store).objectStore(store).getAll()
          r.onsuccess = () => resolve(r.result)
          r.onerror = () => resolve([])
        })
        parts.push(`${info.name}/${store}:${JSON.stringify(rows)}`)
      }
      db.close()
    }
    for (const name of await caches.keys()) {
      const cache = await caches.open(name)
      for (const req of await cache.keys()) {
        const res = await cache.match(req)
        parts.push(`${name}:${req.url}:${res ? await res.clone().text() : ''}`)
      }
    }
    return { text: parts.join('\n'), localKeys: Object.keys(localStorage), sessionKeys: Object.keys(sessionStorage) }
  })
}

// ------------------------------------------------------------------ run
const browser = await chromium.launch()
const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1 })
await intercept(context)
await context.addInitScript(([key, value]) => {
  if (!sessionStorage.getItem('__seeded')) {
    localStorage.setItem(key, value)
    sessionStorage.setItem('__seeded', '1')
  }
}, [`sb-${ref}-auth-token`, JSON.stringify(session)])
const page = await context.newPage()
const csp = []
page.on('console', (m) => /Content Security Policy|Refused to/i.test(m.text()) && csp.push(m.text()))
page.on('console', (m) => m.text().includes('canary') && problems.push('note text appeared in the console'))
page.on('pageerror', (e) => problems.push(`page error ${e.message}`))

await page.goto(`${base}/c/oes2027/attendees`, { waitUntil: 'networkidle' })
await page.getByRole('tab', { name: 'Saved People (0)' }).waitFor()
check('tabs show accurate counts', await page.getByRole('tab', { name: 'All Attendees (4)' }).isVisible())
await audit(page, 'All Attendees, 390px')

// Mouse save; keyboard save (Tab to the star, Space).
await page.getByRole('button', { name: 'Save Alex Rivera' }).click()
await page.getByRole('button', { name: 'Remove Alex Rivera from Saved People' }).waitFor()
check('star saves with one click and the label changes', true)
await page.getByRole('button', { name: 'Save Blake Chen' }).focus()
await page.keyboard.press('Space')
await page.getByRole('button', { name: 'Remove Blake Chen from Saved People' }).waitFor()
check('star works from the keyboard', true)
check('the star has a visible focus indicator', await page.evaluate(() => getComputedStyle(document.activeElement).outlineStyle !== 'none'))
check('saving does not open the profile', new URL(page.url()).pathname === '/c/oes2027/attendees')
check('count updates', await page.getByRole('tab', { name: 'Saved People (2)' }).isVisible())

// Saved People tab: add a note, search it.
await page.getByRole('tab', { name: 'Saved People (2)' }).click()
await page.getByRole('button', { name: /^Add note\s*: Alex Rivera$/ }).click()
await page.getByRole('textbox', { name: 'My private note' }).fill(CANARY)
check('counter updates', await page.getByText(`${CANARY.length} of 1,000 characters`).isVisible())
await audit(page, 'Saved People note editor, 390px')
await page.getByRole('button', { name: 'Save note' }).click()
await page.getByText('Private note saved.').first().waitFor()
check('note shows an indicator, not the full text, on the card', (await page.getByText('You have a private note').isVisible()) && !(await page.getByText(CANARY).isVisible()))
await page.getByRole('searchbox', { name: 'Search saved people' }).fill('trail grants')
check('note text is searchable in Saved People', await page.getByText('1 of 2 saved people match').isVisible())
await page.getByRole('searchbox', { name: 'Search saved people' }).fill('')
await audit(page, 'Saved People, 390px')

// Profile page with the note, desktop width and 200% text.
await page.goto(`${base}/c/oes2027/attendees/${pid(2)}`, { waitUntil: 'networkidle' })
await page.getByRole('heading', { name: 'My private note' }).waitFor()
check('profile page shows the note as plain text', await page.getByText(CANARY).isVisible())
await audit(page, 'Profile with note, 390px')
await page.setViewportSize({ width: 1280, height: 900 })
await page.goto(`${base}/c/oes2027/attendees?view=saved`, { waitUntil: 'networkidle' })
await page.getByText('2 saved people').waitFor()
await audit(page, 'Saved People, 1280px')
await page.setViewportSize({ width: 320, height: 640 })
await page.addStyleTag({ content: 'html { font-size: 200% !important; }' })
await page.waitForTimeout(200)
await audit(page, 'Saved People, 320px at 200% text (main content)', 'main')
check('no CSP violations', csp.length === 0, csp.join(' | '))

// Browser storage after using Saved People and notes.
const dump = await storageDump(page)
check('no note text in any browser storage or cache', !dump.text.includes('canary'))
const leak = dump.text.match(/.{0,80}(Alex Rivera|Blake Chen|Rivera|canary).{0,80}/)
check('no saved-people data in any browser storage or cache', !leak, leak?.[0])
check('localStorage holds only app keys (auth session, non-private flags)', dump.localKeys.every((k) => k.startsWith('sb-') || k.startsWith('conferenceapp:')), dump.localKeys.join(', '))

// Offline cold launch: nothing private appears.
await page.setViewportSize({ width: 390, height: 844 })
await page.goto(`${base}/c/oes2027`, { waitUntil: 'networkidle' })
await page.waitForTimeout(1500)
// Real offline: Supabase requests fail too (route interception would otherwise still answer).
await context.unrouteAll({ behavior: 'ignoreErrors' })
await context.route(`https://${ref}.supabase.co/**`, (route) => route.abort('internetdisconnected'))
await context.setOffline(true)
const offline = await context.newPage()
await offline.goto(`${base}/c/oes2027/attendees?view=saved`).catch(() => {})
await offline.waitForTimeout(2500)
const offlineText = await offline.evaluate(() => document.body.innerText).catch(() => '')
check('offline cold launch shows no saved people or notes', !offlineText.includes('canary') && !offlineText.includes('Alex Rivera'), offlineText.slice(0, 200))
await offline.goto(`${base}/c/oes2027/attendees/${pid(2)}`).catch(() => {})
await offline.waitForTimeout(1500)
const offlineDetail = await offline.evaluate(() => document.body.innerText).catch(() => '')
check('offline profile route shows no note', !offlineDetail.includes('canary'))
await context.setOffline(false)

await browser.close()
server.close()
console.log(`Saved People RPC calls: ${[...new Set(rpcLog)].join(', ')}`)
console.log(passed.map((p) => `PASS ${p}`).join('\n'))
console.log(problems.length ? problems.map((p) => `FAIL ${p}`).join('\n') : 'All Saved People browser checks passed.')
process.exit(problems.length ? 1 : 0)
