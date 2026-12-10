import { useSyncExternalStore } from 'react'
import { hasUnsavedWork } from './unsavedWork'

/** The browser's install prompt event (Chromium); not in the DOM typings. */
interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export interface PwaState {
  /** A new version is installed and waiting; the person decides when to switch. */
  updateAvailable: boolean
  /** The update was requested and the page is about to reload. */
  updating: boolean
  /** The browser offered its own install prompt (Chromium on Android and desktop). */
  canPromptInstall: boolean
  /** Installed during this visit. */
  installedNow: boolean
}

let state: PwaState = { updateAvailable: false, updating: false, canPromptInstall: false, installedNow: false }
const listeners = new Set<() => void>()
let deferredPrompt: BeforeInstallPromptEvent | null = null
let waitingWorker: ServiceWorker | null = null

function set(changes: Partial<PwaState>) {
  state = { ...state, ...changes }
  listeners.forEach((l) => l())
}

const subscribe = (listener: () => void) => {
  listeners.add(listener)
  return () => {
    listeners.delete(listener)
  }
}

export function usePwaState(): PwaState {
  return useSyncExternalStore(subscribe, () => state, () => state)
}

/** True when running as an installed app (any platform). */
export function isStandalone(): boolean {
  if (typeof window === 'undefined') return false
  const media = window.matchMedia?.('(display-mode: standalone)').matches || window.matchMedia?.('(display-mode: fullscreen)').matches
  return Boolean(media) || (navigator as Navigator & { standalone?: boolean }).standalone === true
}

/** Shows the browser's own install prompt. Resolves with the person's choice. */
export async function promptInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  const event = deferredPrompt
  if (!event) return 'unavailable'
  deferredPrompt = null
  set({ canPromptInstall: false })
  await event.prompt()
  const { outcome } = await event.userChoice
  return outcome
}

export type UpdateResult = 'updating' | 'blocked' | 'none'

/**
 * Switches to the waiting version, unless unsaved or in-progress work would
 * be lost; then nothing happens and the caller explains why.
 */
export function applyUpdate(): UpdateResult {
  if (!waitingWorker) return 'none'
  if (hasUnsavedWork()) return 'blocked'
  set({ updating: true })
  waitingWorker.postMessage({ type: 'SKIP_WAITING' })
  return 'updating'
}

const UPDATE_CHECK_MS = 60 * 60 * 1000
const RELOAD_FLAG = 'conferenceapp:chunk-reload'

/**
 * Captures the install prompt, registers the service worker (production
 * builds only) and recovers from a failed dynamic import after a deployment.
 * VITE_SERVICE_WORKER=off unregisters any installed worker instead.
 */
export function initPwa(): void {
  if (typeof window === 'undefined') return

  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault()
    deferredPrompt = event as BeforeInstallPromptEvent
    set({ canPromptInstall: true })
  })
  window.addEventListener('appinstalled', () => {
    deferredPrompt = null
    set({ canPromptInstall: false, installedNow: true })
  })

  // A script from a replaced deployment could not be loaded: reload once to get the current version.
  window.addEventListener('vite:preloadError', (event) => {
    if (sessionStorage.getItem(RELOAD_FLAG)) return
    event.preventDefault()
    sessionStorage.setItem(RELOAD_FLAG, '1')
    window.location.reload()
  })
  window.addEventListener('load', () => window.setTimeout(() => sessionStorage.removeItem(RELOAD_FLAG), 10_000))

  if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
  if (import.meta.env.VITE_SERVICE_WORKER === 'off') {
    void navigator.serviceWorker.getRegistrations().then((regs) => regs.forEach((r) => void r.unregister()))
    return
  }

  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    // Only a requested update reloads the page; a first installation does not.
    if (!state.updating || reloading) return
    reloading = true
    window.location.reload()
  })

  const track = (registration: ServiceWorkerRegistration) => {
    const markWaiting = () => {
      if (registration.waiting && navigator.serviceWorker.controller) {
        waitingWorker = registration.waiting
        set({ updateAvailable: true })
      }
    }
    markWaiting()
    registration.addEventListener('updatefound', () => {
      const installing = registration.installing
      installing?.addEventListener('statechange', () => {
        if (installing.state === 'installed') markWaiting()
      })
    })
    const check = () => void registration.update().catch(() => {})
    window.setInterval(check, UPDATE_CHECK_MS)
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible') check()
    })
  }

  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js', { scope: '/', updateViaCache: 'none' })
      .then(track)
      .catch(() => {
        // The app works without a service worker; offline launch is simply unavailable.
      })
  })
}

/** Test helper: resets module state. */
export function resetPwaStateForTests(next: Partial<PwaState> = {}, worker: ServiceWorker | null = null): void {
  deferredPrompt = null
  waitingWorker = worker
  state = { updateAvailable: false, updating: false, canPromptInstall: false, installedNow: false, ...next }
  listeners.forEach((l) => l())
}

/** Test helper: simulates the browser's install prompt. */
export function offerInstallPromptForTests(event: BeforeInstallPromptEvent): void {
  deferredPrompt = event
  set({ canPromptInstall: true })
}
