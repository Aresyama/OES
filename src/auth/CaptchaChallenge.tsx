import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { appConfig } from '../config/appConfig'
import { loadTurnstile, type TurnstileApi } from './turnstile'

export const captchaCopy = {
  loading: 'Loading a security check…',
  ready: 'Security check complete.',
  instructions: 'Complete the security check to continue. It helps stop automated sign-in requests.',
  blocked:
    "The security check couldn't load. Check your internet connection, or allow content from challenges.cloudflare.com if a content blocker is on, then try again.",
  failed: "The security check didn't succeed. Try again.",
  expired: 'The security check expired. Complete it again.',
  retry: 'Try the security check again',
} as const

type Status = 'loading' | 'waiting' | 'ready' | 'expired' | 'failed' | 'blocked'

export interface Captcha {
  /** Whether a security check is configured for this deployment. */
  enabled: boolean
  /** A fresh single-use token, or null. */
  token: string | null
  /** Returns the current token and starts a new challenge (each token works once). */
  consume: () => string | null
  element: ReactNode
}

/**
 * Cloudflare Turnstile challenge for requesting sign-in codes. Disabled (no
 * script, no widget) when VITE_TURNSTILE_SITE_KEY is not configured. Tokens
 * are kept only in memory, used once, and renewed automatically when they
 * expire. Supabase Auth verifies them on the server.
 */
export function useCaptcha(action = 'sign-in'): Captcha {
  const siteKey = appConfig.turnstileSiteKey
  // The widget is rendered into whichever container is currently mounted (email step or resend).
  const [host, setHost] = useState<HTMLDivElement | null>(null)
  const widget = useRef<{ api: TurnstileApi; id: string } | null>(null)
  const [status, setStatus] = useState<Status>('loading')
  const [token, setToken] = useState<string | null>(null)
  const [attempt, setAttempt] = useState(0)

  useEffect(() => {
    if (!siteKey || !host) return
    let active = true
    loadTurnstile()
      .then((api) => {
        if (!active) return
        const id = api.render(host, {
          sitekey: siteKey,
          action,
          theme: 'light',
          size: 'flexible',
          language: 'en',
          'refresh-expired': 'auto',
          retry: 'auto',
          callback: (value) => {
            setToken(value)
            setStatus('ready')
          },
          'expired-callback': () => {
            setToken(null)
            setStatus('expired')
          },
          'error-callback': () => {
            setToken(null)
            setStatus('failed')
            return true
          },
          'timeout-callback': () => {
            setToken(null)
            setStatus('expired')
          },
        })
        widget.current = { api, id }
        setStatus((current) => (current === 'loading' ? 'waiting' : current))
      })
      .catch(() => active && setStatus('blocked'))
    return () => {
      active = false
      if (widget.current) widget.current.api.remove(widget.current.id)
      widget.current = null
      // The next widget (retry or another step) starts from scratch.
      setToken(null)
      setStatus('loading')
    }
  }, [siteKey, action, attempt, host])

  const consume = useCallback(() => {
    const value = token
    setToken(null)
    if (widget.current) {
      widget.current.api.reset(widget.current.id)
      setStatus('waiting')
    }
    return value
  }, [token])

  const retry = () => {
    setToken(null)
    setAttempt((n) => n + 1)
  }

  if (!siteKey) return { enabled: false, token: null, consume: () => null, element: null }

  const message =
    status === 'blocked' ? captchaCopy.blocked : status === 'failed' ? captchaCopy.failed : status === 'expired' ? captchaCopy.expired : null
  return {
    enabled: true,
    token,
    consume,
    element: (
      <div className="flex flex-col gap-2">
        <p className="text-meta">{captchaCopy.instructions}</p>
        <div ref={setHost} className="min-h-[65px]" />
        <p className="sr-only" role="status">
          {status === 'loading' ? captchaCopy.loading : status === 'ready' ? captchaCopy.ready : ''}
        </p>
        {message && (
          <Alert tone={status === 'expired' ? 'warning' : 'error'} live>
            {message}
            {(status === 'blocked' || status === 'failed') && (
              <Button variant="secondary" size="sm" className="mt-2" onClick={retry}>
                {captchaCopy.retry}
              </Button>
            )}
          </Alert>
        )}
      </div>
    ),
  }
}
