/* MeetCairn service worker (Phase 013). Generated into dist/sw.js at build time;
 * __BUILD_ID__ and __PRECACHE__ are replaced by pwa/serviceWorkerPlugin.ts.
 *
 * Cache boundaries (docs/PWA.md, docs/OFFLINE.md):
 * - Only the application shell listed in PRECACHE (this build's HTML, scripts,
 *   styles, fonts, manifest and icons) is cached, at install time.
 * - Nothing is cached at runtime. Cross-origin requests (Supabase Auth, REST,
 *   RPC, Storage) and non-GET requests are never intercepted.
 * - Navigations go to the network first. The cached shell is used only when
 *   the network request fails outright (offline); redirects (for example a
 *   Cloudflare Access sign-in) and error responses are passed through as is.
 * Public conference content for offline use is stored by the app itself
 * (IndexedDB), never by this worker.
 */
const BUILD_ID = __BUILD_ID__
const PRECACHE = __PRECACHE__
const CACHE_PREFIX = 'conferenceapp-shell-'
const CACHE = CACHE_PREFIX + BUILD_ID
// The HTML entry is cached under '/', its canonical URL (Cloudflare Pages redirects /index.html to /).
const SHELL = '/'
const precached = new Set(PRECACHE)

async function precache() {
  const cache = await caches.open(CACHE)
  await Promise.all(
    PRECACHE.map(async (path) => {
      const response = await fetch(new Request(path, { cache: 'reload', credentials: 'same-origin', redirect: 'error' }))
      const type = response.headers.get('content-type') ?? ''
      const expectsHtml = path === SHELL
      // Never store an error, a redirect, an opaque response, or an HTML fallback page in place of an asset.
      if (!response.ok || response.redirected || response.type !== 'basic' || (!expectsHtml && type.includes('text/html'))) {
        throw new Error(`Precache failed for ${path}`)
      }
      await cache.put(path, response)
    }),
  )
}

self.addEventListener('install', (event) => {
  // A failed install leaves the previous version in control.
  event.waitUntil(precache())
})

self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(names.filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE).map((name) => caches.delete(name)))
      await self.clients.claim()
    })(),
  )
})

self.addEventListener('message', (event) => {
  if (event.data?.type === 'SKIP_WAITING') self.skipWaiting()
  if (event.data?.type === 'GET_VERSION') event.source?.postMessage({ type: 'VERSION', buildId: BUILD_ID })
})

async function navigate(request) {
  try {
    return await fetch(request)
  } catch (error) {
    const shell = await caches.match(SHELL, { cacheName: CACHE })
    if (shell) return shell
    throw error
  }
}

async function shellAsset(request, path) {
  const cached = await caches.match(path, { cacheName: CACHE })
  return cached ?? fetch(request)
}

self.addEventListener('fetch', (event) => {
  const { request } = event
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  if (request.mode === 'navigate') {
    event.respondWith(navigate(request))
    return
  }
  if (url.search === '' && precached.has(url.pathname)) event.respondWith(shellAsset(request, url.pathname))
})
