/**
 * Cloudflare Turnstile loader (Phase 014). The script is loaded only when a
 * site key is configured and only on screens that request a sign-in code.
 * The site key is public; the secret lives only in the Supabase Auth
 * settings, which verify every token on the server.
 */
export const TURNSTILE_SCRIPT = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit'
const LOAD_TIMEOUT_MS = 15_000

export interface TurnstileRenderOptions {
  sitekey: string
  callback: (token: string) => void
  'expired-callback': () => void
  'error-callback': (code?: string) => boolean | void
  'timeout-callback': () => void
  action?: string
  theme?: 'light' | 'dark' | 'auto'
  size?: 'normal' | 'flexible' | 'compact'
  language?: string
  'refresh-expired'?: 'auto' | 'manual' | 'never'
  retry?: 'auto' | 'never'
}

export interface TurnstileApi {
  render: (element: HTMLElement, options: TurnstileRenderOptions) => string
  reset: (widgetId: string) => void
  remove: (widgetId: string) => void
}

declare global {
  interface Window {
    turnstile?: TurnstileApi
  }
}

let loading: Promise<TurnstileApi> | null = null

/** Loads the Turnstile script once. Rejects when it is blocked or does not load in time. */
export function loadTurnstile(): Promise<TurnstileApi> {
  if (window.turnstile) return Promise.resolve(window.turnstile)
  if (loading) return loading
  loading = new Promise<TurnstileApi>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = TURNSTILE_SCRIPT
    script.async = true
    const timer = window.setTimeout(() => fail(), LOAD_TIMEOUT_MS)
    function fail() {
      window.clearTimeout(timer)
      script.remove()
      loading = null
      reject(new Error('turnstile_unavailable'))
    }
    script.onload = () => {
      window.clearTimeout(timer)
      if (window.turnstile) resolve(window.turnstile)
      else fail()
    }
    script.onerror = fail
    document.head.appendChild(script)
  })
  return loading
}

/** Test helper. */
export function resetTurnstileLoaderForTests() {
  loading = null
}
