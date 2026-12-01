import { useEffect, useRef, useState } from 'react'
import { Outlet, useLocation } from 'react-router'
import { attendeeNavItems } from '../../config/navigation'
import type { ConferenceConfig } from '../../conference/types'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { BottomNavigation } from './BottomNavigation'
import { ConferenceHeader } from './ConferenceHeader'
import { DesktopNavigation } from './DesktopNavigation'

export function AppShell({ conference }: { conference: ConferenceConfig }) {
  const { pathname } = useLocation()
  const mainRef = useRef<HTMLElement>(null)
  const isFirstRender = useRef(true)
  const [accountOpen, setAccountOpen] = useState(false)

  useEffect(() => {
    if (isFirstRender.current) {
      isFirstRender.current = false
      return
    }
    mainRef.current?.focus({ preventScroll: true })
    window.scrollTo?.(0, 0)
  }, [pathname])

  const openAccount = () => setAccountOpen(true)

  return (
    <div className="min-h-dvh bg-bg text-text md:flex">
      <a
        href="#main-content"
        className="sr-only z-50 rounded-button bg-surface px-4 py-3 font-semibold text-brand focus:not-sr-only focus:fixed focus:top-2 focus:left-2"
      >
        Skip to main content
      </a>

      <DesktopNavigation items={attendeeNavItems} conference={conference} onAccountClick={openAccount} />

      <div className="flex min-w-0 flex-1 flex-col">
        <ConferenceHeader conference={conference} onAccountClick={openAccount} />
        <main
          id="main-content"
          ref={mainRef}
          tabIndex={-1}
          className="w-full flex-1 pt-6 pr-[max(var(--space-page-x),env(safe-area-inset-right))] pb-[calc(var(--nav-height)+env(safe-area-inset-bottom)+2rem)] pl-[max(var(--space-page-x),env(safe-area-inset-left))] focus:outline-none md:pt-10 md:pb-12"
        >
          <div className="mx-auto w-full max-w-[var(--content-max-width)]">
            <Outlet />
          </div>
        </main>
      </div>

      <BottomNavigation items={attendeeNavItems} conferenceSlug={conference.slug} />

      <Dialog
        open={accountOpen}
        onClose={() => setAccountOpen(false)}
        title="Account"
        description="Sign-in is not available yet. Accounts will be added in a future release for personal agendas and directory profiles."
        footer={
          <Button variant="secondary" onClick={() => setAccountOpen(false)}>
            Close
          </Button>
        }
      />
    </div>
  )
}
