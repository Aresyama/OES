#!/usr/bin/env node
// Inspects a finished build (dist/) before it is deployed anywhere: installed
// brand, Supabase origin in the generated CSP, absence of development
// references and fictional prototype content, and secret-shaped strings.
// Prints the service-worker build id for the release record. Read-only.
//
// Usage: node scripts/verify-release-build.mjs --brand oes --supabase-url https://<ref>.supabase.co [--dist dist]
// See docs/RELEASE_CANDIDATE.md ("Verifying a production build").
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, relative } from 'node:path'

const args = Object.fromEntries(
  process.argv.slice(2).reduce((pairs, arg, i, all) => (arg.startsWith('--') ? [...pairs, [arg.slice(2), all[i + 1]]] : pairs), []),
)
const dist = args.dist ?? 'dist'
const brandId = args.brand
const supabaseUrl = args['supabase-url']
if (!brandId || !supabaseUrl) {
  console.error('Usage: node scripts/verify-release-build.mjs --brand <id> --supabase-url <https origin> [--dist dist]')
  process.exit(2)
}
const expectedOrigin = new URL(supabaseUrl).origin
const brand = JSON.parse(readFileSync(join('branding', brandId, 'brand.json'), 'utf8'))

const DEVELOPMENT_REF = 'njrhqkhmeipbuqptesyx'
const PROTOTYPE_MARKERS = [
  'Fictional sample conference data',
  'Development environment: fictional data only',
  'Preview time (prototype)',
  'Summit Conference Center',
  'trk-econ',
  'Prototype preview · Sample conference content',
  'Sam Carter',
]
const SECRET_PATTERNS = [/sb_secret_[A-Za-z0-9_-]{16,}/, /re_[A-Za-z0-9]{8}_[A-Za-z0-9]{16,}/, /-----BEGIN [A-Z ]*PRIVATE KEY-----/]

const files = []
const walk = (dir) => {
  for (const name of readdirSync(dir)) {
    const path = join(dir, name)
    if (statSync(path).isDirectory()) walk(path)
    else files.push(path)
  }
}
walk(dist)
const textFiles = files.filter((f) => /\.(html|js|css|json|webmanifest|txt|map)$|_headers$|_redirects$/.test(f))
const read = (f) => readFileSync(f, 'utf8')

const problems = []
const check = (ok, message) => {
  if (!ok) problems.push(message)
}

const manifest = JSON.parse(read(join(dist, 'manifest.webmanifest')))
check(manifest.name === brand.name, `manifest name is "${manifest.name}", expected "${brand.name}"`)
check(manifest.short_name === brand.shortName, `manifest short_name is "${manifest.short_name}", expected "${brand.shortName}"`)
check(manifest.id === '/' && manifest.start_url === '/' && manifest.scope === '/', 'manifest id, start_url and scope must stay /')
for (const icon of manifest.icons) check(files.includes(join(dist, icon.src)), `missing icon ${icon.src}`)
check(read(join(dist, 'index.html')).includes(`<title>${brand.name}`), 'index.html title does not use the installed brand name')

const headers = read(join(dist, '_headers'))
const connect = headers.match(/connect-src ([^;]+);/)?.[1] ?? ''
check(connect.split(' ').includes(expectedOrigin), `CSP connect-src does not allow ${expectedOrigin}`)
check(!/\*/.test(connect), 'CSP connect-src contains a wildcard')

for (const file of textFiles) {
  const text = read(file)
  const name = relative(dist, file)
  if (expectedOrigin.includes(DEVELOPMENT_REF) === false) check(!text.includes(DEVELOPMENT_REF), `${name} references the development project`)
  for (const marker of PROTOTYPE_MARKERS) check(!text.includes(marker), `${name} contains prototype content "${marker}"`)
  for (const pattern of SECRET_PATTERNS) check(!pattern.test(text), `${name} contains a secret-shaped string (${pattern})`)
}
check(textFiles.some((f) => read(f).includes(expectedOrigin)), `no file references ${expectedOrigin} (was VITE_SUPABASE_URL set?)`)

const sw = read(join(dist, 'sw.js'))
const buildId = sw.match(/const BUILD_ID = "([0-9a-f]+)"/)?.[1]
check(Boolean(buildId), 'sw.js has no build id (service worker removed with VITE_SERVICE_WORKER=off?)')

console.log(`Brand: ${manifest.name} (${manifest.short_name}), ${manifest.icons.length} icons`)
console.log(`Supabase origin in CSP: ${expectedOrigin}`)
console.log(`Indexing: ${headers.includes('X-Robots-Tag: noindex') ? 'noindex (default)' : 'allowed'}`)
console.log(`Turnstile in CSP: ${headers.includes('challenges.cloudflare.com') ? 'yes' : 'no'}`)
console.log(`Service worker build id: ${buildId ?? 'none'}`)
console.log(`Files checked: ${textFiles.length} text of ${files.length}`)
if (problems.length > 0) {
  console.error(`\n${problems.length} problem(s):\n- ${problems.join('\n- ')}`)
  process.exit(1)
}
console.log('Release build check passed.')
