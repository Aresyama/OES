/* Rollback worker (VITE_SERVICE_WORKER=off): replaces an installed MeetCairn
 * service worker, deletes its application-shell caches and unregisters itself.
 * It intercepts nothing. */
self.addEventListener('install', () => self.skipWaiting())
self.addEventListener('activate', (event) => {
  event.waitUntil(
    (async () => {
      const names = await caches.keys()
      await Promise.all(names.filter((name) => name.startsWith('conferenceapp-shell-')).map((name) => caches.delete(name)))
      await self.registration.unregister()
    })(),
  )
})
