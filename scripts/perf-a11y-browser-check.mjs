// Phase 014 real-browser check: performance baseline, accessibility (axe) and
// Content Security Policy, using the generated _headers exactly as Cloudflare
// Pages would apply them.
// Usage: build live into a directory with the development Supabase URL (the
// CSP allows only that origin), e.g.
//   VITE_APP_MODE=live VITE_INSTALL_BRAND=oes VITE_SUPABASE_URL=https://njrhqkhmeipbuqptesyx.supabase.co \
//   VITE_SUPABASE_PUBLISHABLE_KEY=sb_publishable_example npx vite build --outDir /tmp/perf/dist
//   node scripts/perf-a11y-browser-check.mjs /tmp/perf/dist [--no-throttle]
// Text responses are gzip-compressed as Cloudflare would. Every Supabase request is intercepted with a bounded fictional fixture
// (3 days, 75 sessions, 60 speakers, 250 directory listings); nothing reaches Supabase.
import { createRequire } from 'node:module'
import { createServer } from 'node:http'
import { readFileSync, existsSync, statSync } from 'node:fs'
import { join, extname } from 'node:path'
import { gzipSync } from 'node:zlib'
const { chromium } = createRequire(import.meta.url)('playwright')

const dist = process.argv[2] ?? '/tmp/perf/dist'
const throttle = !process.argv.includes('--no-throttle')
const port = 4175
const base = `http://localhost:${port}`
const ref = 'njrhqkhmeipbuqptesyx'
const ts = '2026-12-01T00:00:00Z'

// ------------------------------------------------------------------ static host applying _headers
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
  let file = join(dist, path)
  if (!file.startsWith(dist) || !existsSync(file) || statSync(file).isDirectory()) file = join(dist, 'index.html')
  const headers = { 'content-type': types[extname(file)] ?? 'application/octet-stream' }
  for (const rule of headerRules) if (matches(rule.pattern, path)) Object.assign(headers, rule.headers)
  delete headers['strict-transport-security'] // not meaningful on http://localhost
  headers['content-security-policy'] = (headers['content-security-policy'] ?? '').replace(/;\s*upgrade-insecure-requests/, '')
  let body = readFileSync(file)
  // Cloudflare compresses text responses (Brotli or gzip); gzip approximates it.
  if (/\.(html|js|css|webmanifest)$/.test(file) && /gzip/.test(req.headers['accept-encoding'] ?? '')) {
    body = gzipSync(body, { level: 9 })
    headers['content-encoding'] = 'gzip'
  }
  res.writeHead(200, headers)
  res.end(body)
})
await new Promise((resolve) => server.listen(port, resolve))

// ------------------------------------------------------------------ bounded fictional fixture
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const now = Math.floor(Date.now() / 1000)
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'user-1', email: 'casey@example.test', role: 'authenticated', aal: 'aal1', exp: now + 3600, session_id: 's1' })}.sig`
const user = { id: 'user-1', email: 'casey@example.test', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, factors: [] }
const session = { access_token: jwt, refresh_token: 'r', expires_at: now + 3600, expires_in: 3600, token_type: 'bearer', user }
const conf = { id: 'conf-1', organization_id: 'org-1', slug: 'oes2027', name: 'Fictional Mountain Conference 2027', short_name: 'Fictional Conference', year: 2027, description: null, location: 'Example City', time_zone: 'America/Los_Angeles', start_date: '2027-10-05', end_date: '2027-10-07', logo_url: null, logo_asset_id: null, registration_links: [], directory_open: true, primary_color: '#2E5445', secondary_color: '#3F6E53', accent_color: '#F5AC2C', subtle_color: '#E3EFE8', background_color: '#F9F1DD', welcome_message: 'Welcome.', registration_url: null, contact_name: null, contact_email: null, evaluation_url: null, status: 'published', published_at: ts, created_at: ts, updated_at: ts }
const pad = (n) => String(n).padStart(2, '0')
const days = [5, 6, 7].map((d, i) => ({ id: `day-${i + 1}`, conference_id: 'conf-1', date: `2027-10-${pad(d)}`, day_number: i + 1, title: `Day ${i + 1}`, description: null, status: 'published', created_at: ts, updated_at: ts }))
const rooms = Array.from({ length: 5 }, (_, i) => ({ id: `room-${i}`, conference_id: 'conf-1', venue_id: 'venue-1', name: `Room ${i + 1}`, description: null, accessibility_notes: null, capacity: 80, display_order: i, status: 'published', created_at: ts, updated_at: ts }))
const speakers = Array.from({ length: 60 }, (_, i) => ({ id: `spk-${i}`, conference_id: 'conf-1', first_name: `Speaker${i}`, last_name: 'Example', professional_title: 'Director', organization: 'Example Collaborative', biography: 'A fictional speaker biography of moderate length. '.repeat(4), photo_url: null, photo_asset_id: null, website_url: null, linkedin_url: null, featured: i < 4, status: 'published', created_at: ts, updated_at: ts }))
const sessions = Array.from({ length: 75 }, (_, i) => {
  const day = days[Math.floor(i / 25)]
  const slot = i % 25
  const hour = 15 + Math.floor(slot / 5)
  return { id: `ses-${i}`, conference_id: 'conf-1', day_id: day.id, type_id: 'type-1', track_id: null, room_id: rooms[slot % 5].id, title: `Fictional session ${i + 1}`, short_description: 'Short fictional description.', description: 'Fictional session description. '.repeat(10), start_at: `${day.date}T${pad(hour)}:00:00+00:00`, end_at: `${day.date}T${pad(hour)}:45:00+00:00`, notice: null, status: 'published', schedule_status: 'scheduled', featured: i % 20 === 0, display_order: i, created_at: ts, updated_at: ts }
})
const tables = {
  conferences: [conf],
  conference_days: days,
  session_types: [{ id: 'type-1', conference_id: 'conf-1', name: 'Breakout', description: null, display_order: 1, status: 'published', created_at: ts, updated_at: ts }],
  tracks: [],
  venues: [{ id: 'venue-1', conference_id: 'conf-1', name: 'Example Hall', description: null, display_order: 1, status: 'published', address: '1 Example Way', city: 'Example City', region: null, postal_code: null, country: null, latitude: null, longitude: null, map_url: null, accessibility_notes: 'Step-free entrance.', parking_notes: null, created_at: ts, updated_at: ts }],
  rooms,
  speakers,
  sessions,
  session_speakers: sessions.map((s, i) => ({ conference_id: 'conf-1', session_id: s.id, speaker_id: speakers[i % 60].id, display_order: 0, optional_role: null, created_at: ts })),
  announcements: Array.from({ length: 20 }, (_, i) => ({ id: `ann-${i}`, conference_id: 'conf-1', title: `Announcement ${i + 1}`, message: 'Fictional announcement.', priority: i === 0 ? 'urgent' : 'normal', status: 'published', published_at: ts, expires_at: null, created_at: ts, updated_at: ts })),
  resources: [],
  sponsors: [],
  information_items: [],
  conference_assets: [],
  attendee_profiles: [{ id: 'p-1', conference_id: 'conf-1', user_id: 'user-1', first_name: 'Casey', last_name: 'Example', organization: null, professional_title: null, biography: null, interests: [], photo_url: null, website_url: null, linkedin_url: null, public_email: null, show_public_email: false, directory_opt_in: true, created_at: ts, updated_at: ts }],
  attendee_directory: Array.from({ length: 250 }, (_, i) => ({ attendee_profile_id: `p-${i + 2}`, conference_id: 'conf-1', user_id: `user-${i + 2}`, first_name: `Attendee${i}`, last_name: 'Example', organization: 'Example Organization', professional_title: 'Coordinator', biography: null, interests: ['trails', 'policy'], photo_url: null, website_url: null, linkedin_url: null, public_email: null, speaker_id: null, updated_at: ts })),
  agenda_entries: sessions.slice(0, 12).map((s) => ({ conference_id: 'conf-1', user_id: 'user-1', session_id: s.id, added_at: ts })),
}
let supabaseRequests = 0
let supabaseBytes = 0
async function intercept(context) {
  await context.route(`https://${ref}.supabase.co/**`, async (route) => {
    const req = route.request()
    const path = new URL(req.url()).pathname
    supabaseRequests++
    const reply = (json) => {
      supabaseBytes += JSON.stringify(json).length
      return route.fulfill({ json })
    }
    if (path.startsWith('/auth/v1/')) return reply(path.includes('/user') ? user : {})
    if (path.startsWith('/rest/v1/rpc/')) return reply(path.endsWith('verify_conference_membership') ? 'verified' : null)
    if (path.startsWith('/rest/v1/')) {
      const rows = tables[path.split('/').pop()] ?? []
      if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'access-control-expose-headers': 'content-range', 'content-range': `0-0/${rows.length}` }, body: '' })
      const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      return reply(single ? (rows[0] ?? null) : rows)
    }
    return route.fulfill({ status: 404, body: '' })
  })
}

// ------------------------------------------------------------------ run
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
const problems = []
const rows = []
const browser = await chromium.launch()
const pages = [
  ['Home', '/c/oes2027', false],
  ['Schedule', '/c/oes2027/schedule', false],
  ['Session', '/c/oes2027/sessions/ses-3', false],
  ['Speakers', '/c/oes2027/speakers', false],
  ['My Agenda', '/c/oes2027/my-agenda', true],
  ['Attendees (250)', '/c/oes2027/attendees', true],
  ['My profile', '/c/oes2027/profile', true],
  ['Install', '/c/oes2027/install', false],
  ['Admin sign-in', '/admin', false],
]
for (const [label, path, signedIn] of pages) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, serviceWorkers: 'block' })
  await intercept(context)
  if (signedIn) await context.addInitScript(([key, value]) => localStorage.setItem(key, value), [`sb-${ref}-auth-token`, JSON.stringify(session)])
  await context.addInitScript(() => {
    window.__lcp = 0
    new PerformanceObserver((list) => {
      for (const entry of list.getEntries()) window.__lcp = entry.startTime
    }).observe({ type: 'largest-contentful-paint', buffered: true })
  })
  const page = await context.newPage()
  const csp = []
  page.on('console', (m) => /Content Security Policy|Refused to/i.test(m.text()) && csp.push(m.text()))
  page.on('pageerror', (e) => problems.push(`${label}: page error ${e.message}`))
  const cdp = await context.newCDPSession(page)
  if (throttle) {
    // Lighthouse-style mobile: 150 ms RTT, 1.6 Mbps down, 750 kbps up, 4x CPU slowdown.
    await cdp.send('Network.enable')
    await cdp.send('Network.emulateNetworkConditions', { offline: false, latency: 150, downloadThroughput: (1.6 * 1024 * 1024) / 8, uploadThroughput: (750 * 1024) / 8 })
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 4 })
  }
  supabaseRequests = 0
  supabaseBytes = 0
  await page.goto(base + path, { waitUntil: 'networkidle' })
  await page.waitForTimeout(500)
  const m = await page.evaluate(() => {
    const nav = performance.getEntriesByType('navigation')[0]
    const fcp = performance.getEntriesByName('first-contentful-paint')[0]?.startTime ?? 0
    const res = performance.getEntriesByType('resource').filter((r) => r.name.startsWith(location.origin))
    return {
      dcl: Math.round(nav.domContentLoadedEventEnd),
      load: Math.round(nav.loadEventEnd),
      fcp: Math.round(fcp),
      lcp: Math.round(window.__lcp),
      transfer: res.reduce((sum, r) => sum + r.transferSize, 0) + nav.transferSize,
      requests: res.length + 1,
      dom: document.getElementsByTagName('*').length,
      h1: document.querySelector('h1')?.textContent ?? '',
    }
  })
  await page.evaluate(axeSource)
  const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}(${v.nodes.length})`))
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
  if (violations.length) problems.push(`${label}: axe ${violations.join(', ')}`)
  if (overflow > 1) problems.push(`${label}: horizontal overflow ${overflow}px`)
  if (csp.length) problems.push(`${label}: CSP ${csp.join(' | ')}`)
  rows.push({ page: label, h1: m.h1, fcp: m.fcp, lcp: m.lcp, dcl: m.dcl, load: m.load, 'app KB': Math.round(m.transfer / 1024), requests: m.requests, 'Supabase req': supabaseRequests, 'Supabase KB': Math.round(supabaseBytes / 1024), 'DOM nodes': m.dom, axe: violations.length })
  await context.close()
}
await browser.close()
server.close()
console.log(`Chromium ${throttle ? 'throttled (150 ms RTT, 1.6 Mbps, 4x CPU)' : 'unthrottled'}, 390x844, cold load, service worker blocked`)
console.table(rows)
console.log(problems.length ? problems.join('\n') : 'No axe violations, no horizontal overflow, no CSP violations.')
process.exit(problems.length ? 1 : 0)
