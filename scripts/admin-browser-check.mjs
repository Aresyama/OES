// Usage: build live with the dev Supabase URL into /tmp/browser/dist, run vite preview on :4173, then node scripts/admin-browser-check.mjs
// Screenshots go to /tmp/browser/shots. No real Supabase requests are made.
// Live build, real Chromium, Supabase requests intercepted with fictional data.
import { createRequire } from 'node:module'
const { chromium } = createRequire(import.meta.url)('playwright')
import { readFileSync, mkdirSync } from 'node:fs'

const base = 'http://localhost:4173'
const ref = 'njrhqkhmeipbuqptesyx'
const ts = '2026-12-01T00:00:00Z'
const b64 = (o) => Buffer.from(JSON.stringify(o)).toString('base64url')
const now = Math.floor(Date.now() / 1000)
const jwt = `${b64({ alg: 'HS256', typ: 'JWT' })}.${b64({ sub: 'admin-1', email: 'organizer@example.test', role: 'authenticated', aal: 'aal2', amr: [{ method: 'totp', timestamp: now }], exp: now + 3600, session_id: 's1' })}.sig`
const user = { id: 'admin-1', email: 'organizer@example.test', aud: 'authenticated', role: 'authenticated', app_metadata: {}, user_metadata: {}, factors: [{ id: 'f1', factor_type: 'totp', status: 'verified' }] }
const session = { access_token: jwt, refresh_token: 'r', expires_at: now + 3600, expires_in: 3600, token_type: 'bearer', user }

const conf = { id: 'conf-1', organization_id: 'org-1', slug: 'oes2027', name: 'Fictional Mountain Conference 2027', short_name: 'Fictional Conference', year: 2027, description: null, location: 'Example City', time_zone: 'America/Los_Angeles', start_date: '2027-10-05', end_date: '2027-10-07', logo_url: null, logo_asset_id: null, registration_links: [{ label: 'Group registration', url: 'https://example.test/group' }], directory_open: true, primary_color: '#173C34', secondary_color: '#286052', accent_color: '#D5A052', subtle_color: '#DCE9DF', background_color: '#F7F8F4', welcome_message: 'Welcome.', registration_url: 'https://example.test/register', contact_name: null, contact_email: null, evaluation_url: null, status: 'draft', published_at: null, created_at: ts, updated_at: ts }
const tables = {
  conference_creators: [{ organization_id: 'org-1', user_id: 'admin-1' }],
  conference_admins: [{ conference_id: 'conf-1', conferences: { id: 'conf-1', organization_id: 'org-1', slug: 'oes2027', name: conf.name, short_name: conf.short_name, status: 'draft', start_date: conf.start_date, end_date: conf.end_date } }],
  conferences: [conf],
  conference_days: [{ id: 'day-1', conference_id: 'conf-1', date: '2027-10-05', day_number: 1, title: 'Opening day', description: null, status: 'published', created_at: ts, updated_at: ts }],
  session_types: [{ id: 'type-1', conference_id: 'conf-1', name: 'Keynote', description: null, display_order: 1, status: 'published', created_at: ts, updated_at: ts }],
  tracks: [{ id: 'track-1', conference_id: 'conf-1', name: 'Community', description: null, color: '#286052', display_order: 1, status: 'draft', created_at: ts, updated_at: ts }],
  venues: [{ id: 'venue-1', conference_id: 'conf-1', name: 'Example Hall', description: null, display_order: 1, status: 'published', address: '1 Example Way', city: 'Example City', region: null, postal_code: null, country: null, latitude: null, longitude: null, map_url: null, accessibility_notes: 'Step-free entrance.', parking_notes: null, created_at: ts, updated_at: ts }],
  rooms: [{ id: 'room-1', conference_id: 'conf-1', venue_id: 'venue-1', name: 'Main Room', description: null, accessibility_notes: null, capacity: 200, display_order: 1, status: 'published', created_at: ts, updated_at: ts }],
  speakers: [{ id: 'spk-1', conference_id: 'conf-1', first_name: 'Morgan', last_name: 'Example', professional_title: 'Director', organization: 'Example Collaborative', biography: null, photo_url: null, photo_asset_id: null, website_url: null, linkedin_url: null, featured: true, status: 'published', created_at: ts, updated_at: ts }],
  sessions: [
    { id: 'ses-1', conference_id: 'conf-1', day_id: 'day-1', type_id: 'type-1', track_id: 'track-1', room_id: 'room-1', title: 'Opening keynote with a deliberately long title to check wrapping on small screens', short_description: null, description: null, start_at: '2027-10-05T16:30:00+00:00', end_at: '2027-10-05T17:15:00+00:00', notice: null, status: 'published', schedule_status: 'rescheduled', featured: true, display_order: 1, first_published_at: ts, created_at: ts, updated_at: ts },
    { id: 'ses-2', conference_id: 'conf-1', day_id: 'day-1', type_id: 'type-1', track_id: null, room_id: 'room-1', title: 'Workshop', short_description: null, description: null, start_at: '2027-10-05T17:00:00+00:00', end_at: '2027-10-05T18:00:00+00:00', notice: null, status: 'draft', schedule_status: 'scheduled', featured: false, display_order: 2, first_published_at: null, created_at: ts, updated_at: ts },
  ],
  session_speakers: [{ conference_id: 'conf-1', session_id: 'ses-1', speaker_id: 'spk-1', display_order: 0, optional_role: 'Moderator', created_at: ts }],
  announcements: [{ id: 'ann-1', conference_id: 'conf-1', title: 'Shuttle times', message: 'Shuttles leave every 20 minutes.', priority: 'urgent', status: 'published', published_at: ts, expires_at: '2027-12-01T00:00:00Z', created_at: ts, updated_at: ts }],
  resources: [{ id: 'res-1', conference_id: 'conf-1', title: 'Program', description: null, kind: 'document', url: null, asset_id: null, status: 'draft', availability_status: 'coming_soon', display_order: 1, created_at: ts, updated_at: ts }],
  sponsors: [{ id: 'sp-1', conference_id: 'conf-1', name: 'Example Partner', tier: 'Partner', description: null, logo_url: null, logo_asset_id: null, website_url: null, display_order: 1, status: 'published', created_at: ts, updated_at: ts }],
  information_items: [{ id: 'info-1', conference_id: 'conf-1', title: 'Parking', category: 'Transportation', content: 'Parking details.', is_pending: true, display_order: 1, status: 'published', created_at: ts, updated_at: ts }],
  audit_log: [{ id: 'au-1', conference_id: 'conf-1', actor_user_id: 'admin-1', entity_type: 'session', entity_id: 'ses-1', action: 'session.updated', safe_metadata: {}, occurred_at: ts }],
  conference_registrants: [
    { id: 'reg-1', conference_id: 'conf-1', registration_email: 'avery.example+oes@example.test', normalized_email: 'avery.example+oes@example.test', full_name: 'Avery Example', registration_status: 'eligible', access_source: 'import', revoked_reason: null, decided_at: null, decided_by: null, source_registered_at: null, external_registration_id: null, first_name: null, last_name: null, imported_at: ts, updated_at: ts },
    { id: 'reg-2', conference_id: 'conf-1', registration_email: 'blake@example.test', normalized_email: 'blake@example.test', full_name: null, registration_status: 'revoked', access_source: 'manual', revoked_reason: 'registration_canceled', decided_at: ts, decided_by: 'admin-1', source_registered_at: null, external_registration_id: null, first_name: null, last_name: null, imported_at: ts, updated_at: ts },
  ],
  conference_memberships: [{ registrant_id: 'reg-1', status: 'active', verified_at: ts }],
  registration_source_observations: [{ registrant_id: 'reg-1', source_id: 'src-1', last_status: 'Registered', last_meaning: 'eligible', last_seen_at: ts }],
  registration_sources: [{ id: 'src-1', conference_id: 'conf-1', name: 'Registration platform', notes: null, status_mappings: { registered: 'eligible', canceled: 'revoke' }, created_by: null, created_at: ts, updated_at: ts }],
  registration_import_batches: [{ id: 'b-1', conference_id: 'conf-1', source_id: 'src-1', idempotency_key: 'k', file_label: 'participants.xlsx', rows_read: 120, counts: { new: 100, unchanged: 15, review: 5 }, status: 'completed', created_by: null, created_at: ts, completed_at: ts }],
}

async function intercept(page) {
  await page.route(`https://${ref}.supabase.co/**`, async (route) => {
    const req = route.request()
    const url = new URL(req.url())
    const path = url.pathname
    if (path.startsWith('/auth/v1/')) {
      if (path.endsWith('/factors') || path.includes('/user')) return route.fulfill({ json: user })
      return route.fulfill({ json: {} })
    }
    if (path.startsWith('/rest/v1/rpc/')) {
      const name = path.split('/').pop()
      if (name === 'my_conference_data') return route.fulfill({ json: [{ conference_id: 'conf-1', conference_name: conf.name, conference_status: 'archived', has_profile: true, directory_listed: true, email_shared: false, agenda_count: 3 }] })
      if (name === 'admin_list_assets') return route.fulfill({ json: [{ id: 'a-1', kind: 'document', storage_path: 'conf-1/a-1', mime_type: 'application/pdf', byte_size: 120000, width: null, height: null, label: 'program-draft.pdf', status: 'ready', created_at: ts, in_use: false, stored: true, validation_status: 'legacy_unverified', validation_error: null, validated_at: null }] })
      return route.fulfill({ json: null })
    }
    if (path.startsWith('/rest/v1/')) {
      const table = path.split('/').pop()
      const rows = tables[table] ?? []
      if (req.method() === 'HEAD') return route.fulfill({ status: 200, headers: { 'access-control-expose-headers': 'content-range', 'content-range': `0-0/${rows.length}` }, body: '' })
      const single = (req.headers()['accept'] ?? '').includes('vnd.pgrst.object')
      return route.fulfill({ json: single ? rows[0] ?? null : rows, headers: { 'content-range': `0-${rows.length}/${rows.length}` } })
    }
    if (path.startsWith('/storage/v1/')) return route.fulfill({ json: [] })
    return route.fulfill({ status: 404, body: '' })
  })
}

const pages = ['', '/settings', '/settings/create-next', '/schedule', '/schedule/ses-2', '/program', '/speakers', '/locations', '/announcements', '/resources', '/sponsors', '/info', '/files', '/attendees', '/attendees/import', '/attendees/history', '/activity', '/preview', '/account/data']
const axeSource = readFileSync('node_modules/axe-core/axe.min.js', 'utf8')
mkdirSync('/tmp/browser/shots', { recursive: true })

const browser = await chromium.launch()
const problems = []
for (const [label, viewport] of [['phone', { width: 375, height: 800 }], ['desktop', { width: 1280, height: 900 }]]) {
  const context = await browser.newContext({ viewport, deviceScaleFactor: 1 })
  await context.addInitScript(([key, value]) => localStorage.setItem(key, value), [`sb-${ref}-auth-token`, JSON.stringify(session)])
  const page = await context.newPage()
  page.on('pageerror', (e) => problems.push(`${label}: page error ${e.message}`))
  page.on('console', (m) => m.type() === 'error' && problems.push(`${label}: console ${m.text().slice(0, 200)}`))
  await intercept(page)
  for (const p of pages) {
    await page.goto(p.startsWith('/account') ? `${base}${p}` : `${base}/admin/c/oes2027${p}`)
    await page.waitForSelector('main h1', { timeout: 10000 }).catch(() => problems.push(`${label} ${p}: no heading`))
    await page.waitForTimeout(400)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (overflow > 1) problems.push(`${label} ${p}: horizontal overflow ${overflow}px`)
    await page.addScriptTag({ content: axeSource })
    const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => `${v.id}: ${v.nodes.slice(0, 2).map((n) => n.target.join(' ')).join(', ')}`))
    for (const v of violations) problems.push(`${label} ${p}: axe ${v}`)
    const small = await page.evaluate(() =>
      [...document.querySelectorAll('main button, main a, main select, main input:not([type=checkbox]):not(.sr-only)')]
        .filter((el) => { const r = el.getBoundingClientRect(); return r.width > 0 && r.height > 0 && r.height < 43.5 && getComputedStyle(el).display !== 'inline' })
        .map((el) => `${el.tagName} "${(el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30)}" ${Math.round(el.getBoundingClientRect().height)}px`),
    )
    for (const s of small.slice(0, 3)) problems.push(`${label} ${p}: small target ${s}`)
    await page.screenshot({ path: `/tmp/browser/shots/${label}${p.replace(/\//g, '_') || '_overview'}.png`, fullPage: true })
  }
  // Create next conference: walk the wizard to the review step.
  await page.goto(`${base}/admin/c/oes2027/settings/create-next`)
  await page.getByLabel(/^New conference name/).fill('Fictional Mountain Conference 2028')
  await page.getByLabel(/^Short name/).fill('Fictional 2028')
  await page.getByLabel(/^Web address/).fill('fictional-2028')
  await page.getByLabel(/^Start date/).fill('2028-10-03')
  await page.getByLabel(/^End date/).fill('2028-10-05')
  for (const step of ['configuration', 'review']) {
    await page.getByRole('button', { name: 'Continue' }).click()
    await page.waitForTimeout(400)
    await page.addScriptTag({ content: axeSource })
    const violations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => v.id))
    for (const v of violations) problems.push(`${label} create-next ${step}: axe ${v}`)
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)
    if (overflow > 1) problems.push(`${label} create-next ${step}: horizontal overflow ${overflow}px`)
    await page.screenshot({ path: `/tmp/browser/shots/${label}_create-next_${step}.png`, fullPage: true })
  }
  // Phase 014: inactivity lock dialog (activity recorded 31 minutes ago).
  await page.evaluate(() => localStorage.setItem('conferenceapp:admin:last-activity', String(Date.now() - 31 * 60 * 1000)))
  await page.goto(`${base}/admin/c/oes2027`)
  const lock = page.getByRole('dialog', { name: 'Administration locked' })
  await lock.waitFor({ timeout: 10000 }).catch(() => problems.push(`${label}: inactivity lock dialog not shown`))
  await page.waitForTimeout(400)
  await page.addScriptTag({ content: axeSource })
  const lockViolations = await page.evaluate(async () => (await window.axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] })).violations.map((v) => v.id))
  for (const v of lockViolations) problems.push(`${label} lock dialog: axe ${v}`)
  const focusInDialog = await page.evaluate(() => Boolean(document.activeElement?.closest('dialog')))
  if (!focusInDialog) problems.push(`${label} lock dialog: focus is not inside the dialog`)
  await page.keyboard.press('Escape')
  if (!(await lock.isVisible())) problems.push(`${label} lock dialog: Escape dismissed the lock`)
  await page.screenshot({ path: `/tmp/browser/shots/${label}_lock.png`, fullPage: true })
  await context.close()
}
await browser.close()
console.log(problems.length ? problems.join('\n') : 'No problems found')
