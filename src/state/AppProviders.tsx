import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import { Outlet } from 'react-router'
import { LiveAuthProvider } from '../auth/LiveAuthProvider'
import { appMode } from '../config/appMode'
import { getSupabaseClient } from '../lib/supabase'
import { ConfigurationErrorPage } from '../pages/ConfigurationErrorPage'
import { AppUpdateBanner } from '../components/layout/AppUpdateBanner'
import { DEMO_USER, prototypeEnabled, type DemoUser } from '../prototype/prototypeConfig'
import { demoSessionKey } from './agendaStorage'
import { AnnouncerContext, DemoAuthContext } from './contexts'
import { useStoredValue } from './localStore'

function AnnouncerProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('')
  const toggle = useRef(false)
  const announce = useCallback((text: string) => {
    // Alternate a zero-width suffix so repeated messages are re-announced.
    toggle.current = !toggle.current
    setMessage(text + (toggle.current ? '​' : ''))
  }, [])
  const value = useMemo(() => ({ announce }), [announce])
  return (
    <AnnouncerContext.Provider value={value}>
      {children}
      <div role="status" aria-live="polite" aria-atomic="true" className="sr-only" data-testid="announcer">
        {message}
      </div>
    </AnnouncerContext.Provider>
  )
}

function DemoAuthProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useStoredValue<{ userId: string }>(prototypeEnabled ? demoSessionKey : null)
  const user: DemoUser | null = prototypeEnabled && session?.userId === DEMO_USER.id ? DEMO_USER : null
  const value = useMemo(
    () => ({
      enabled: prototypeEnabled,
      user,
      signIn: () => {
        if (prototypeEnabled) setSession({ userId: DEMO_USER.id })
      },
      signOut: () => setSession(null),
    }),
    [user, setSession],
  )
  return <DemoAuthContext.Provider value={value}>{children}</DemoAuthContext.Provider>
}

/**
 * Application-wide providers, mounted as the root layout route. Live mode
 * requires valid public Supabase configuration and otherwise stops at a
 * configuration error (never falling back to prototype content). The demo
 * auth provider is always mounted but is disabled outside prototype mode.
 */
export function AppProviders() {
  const client = appMode === 'live' ? getSupabaseClient() : null
  if (appMode === 'live' && !client) return <ConfigurationErrorPage />
  const app = (
    <DemoAuthProvider>
      <AppUpdateBanner />
      <Outlet />
    </DemoAuthProvider>
  )
  return <AnnouncerProvider>{client ? <LiveAuthProvider client={client}>{app}</LiveAuthProvider> : app}</AnnouncerProvider>
}
