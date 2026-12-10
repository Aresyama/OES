import { LockKeyhole } from 'lucide-react'
import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { AdminMfa } from '../auth/AdminMfa'
import { useRequiredLiveAuth } from '../auth/LiveAuthContext'
import { Alert } from '../components/ui/Alert'
import { Button } from '../components/ui/Button'
import { ADMIN_ACTIVITY_KEY, ADMIN_IDLE_LIMIT_MS, ADMIN_IDLE_WARNING_MS, ADMIN_MFA_MAX_AGE_MS, ADMIN_MFA_WARNING_MS, adminSessionCopy } from './adminSession'

/**
 * Administrator session protection (Phase 014).
 *
 * - Inactivity lock (interface only): after 30 minutes without activity in
 *   administration, the screen locks until the administrator enters a current
 *   authenticator code. Pages stay mounted underneath, so unsaved form input
 *   survives. The last activity time is kept in localStorage (a timestamp
 *   only) so reloading or opening another tab does not skip the lock.
 * - Maximum verification age: the DATABASE refuses administrator operations
 *   when the session's MFA verification is older than 8 hours
 *   (private.has_mfa). This guard mirrors that limit so administrators are
 *   asked to verify again before requests start failing.
 *
 * The inactivity lock is a convenience control on this device, not an
 * authorization boundary; the 8-hour limit is enforced by the database.
 */

const ACTIVITY_EVENTS = ['pointerdown', 'keydown', 'wheel', 'touchstart'] as const
const WRITE_THROTTLE_MS = 15_000

function readLastActivity(): number | null {
  try {
    const value = Number(window.localStorage.getItem(ADMIN_ACTIVITY_KEY))
    return Number.isFinite(value) && value > 0 ? value : null
  } catch {
    return null
  }
}
function writeLastActivity(time: number) {
  try {
    window.localStorage.setItem(ADMIN_ACTIVITY_KEY, String(time))
  } catch {
    // Storage unavailable: the in-memory timer still applies in this tab.
  }
}

type LockReason = 'idle' | 'expired' | 'manual' | null

export function AdminSessionGuard({ children, now = () => Date.now() }: { children: ReactNode; now?: () => number }) {
  const auth = useRequiredLiveAuth()
  const [lastActivity, setLastActivity] = useState(() => {
    const stored = readLastActivity()
    return stored ?? now()
  })
  const [clock, setClock] = useState(now)
  const [manualLock, setManualLock] = useState(false)
  // Verification completed here; the refreshed token (with its new amr time) arrives a moment later.
  const [verifiedHere, setVerifiedHere] = useState<number | null>(null)
  const lastWrite = useRef(0)

  const idleFor = clock - lastActivity
  const mfaTime = auth.mfaVerifiedAt === null ? null : Math.max(auth.mfaVerifiedAt, verifiedHere ?? 0)
  const mfaAge = mfaTime === null ? null : clock - mfaTime

  const lock: LockReason =
    mfaAge !== null && mfaAge >= ADMIN_MFA_MAX_AGE_MS ? 'expired' : idleFor >= ADMIN_IDLE_LIMIT_MS ? 'idle' : manualLock ? 'manual' : null

  const recordActivity = useCallback(() => {
    if (lock) return
    const time = now()
    // Activity after a long absence (e.g. a sleeping device) must not skip the lock.
    if (time - lastActivity >= ADMIN_IDLE_LIMIT_MS) {
      setClock(time)
      return
    }
    setLastActivity(time)
    if (time - lastWrite.current > WRITE_THROTTLE_MS) {
      lastWrite.current = time
      writeLastActivity(time)
    }
  }, [lock, lastActivity, now])

  // First visit in this browser: start the idle clock.
  useEffect(() => {
    if (readLastActivity() === null) writeLastActivity(lastActivity)
  }, [lastActivity])

  useEffect(() => {
    for (const type of ACTIVITY_EVENTS) window.addEventListener(type, recordActivity, { passive: true })
    return () => {
      for (const type of ACTIVITY_EVENTS) window.removeEventListener(type, recordActivity)
    }
  }, [recordActivity])

  useEffect(() => {
    const tick = () => {
      const stored = readLastActivity()
      // Activity in another tab counts.
      if (stored && stored > lastActivity) setLastActivity(stored)
      setClock(now())
    }
    const timer = window.setInterval(tick, 15_000)
    document.addEventListener('visibilitychange', tick)
    return () => {
      window.clearInterval(timer)
      document.removeEventListener('visibilitychange', tick)
    }
  }, [lastActivity, now])


  // A successful authenticator verification unlocks and restarts both clocks.
  const unlock = useCallback(() => {
    const time = now()
    setVerifiedHere(time)
    writeLastActivity(time)
    setLastActivity(time)
    setClock(time)
    setManualLock(false)
  }, [now])

  const idleWarning = !lock && idleFor >= ADMIN_IDLE_LIMIT_MS - ADMIN_IDLE_WARNING_MS
  const expiryWarning = !lock && mfaAge !== null && mfaAge >= ADMIN_MFA_MAX_AGE_MS - ADMIN_MFA_WARNING_MS

  return (
    <>
      {(idleWarning || expiryWarning) && (
        <div className="px-4 pt-3 md:px-8">
          <Alert tone="warning" live>
            {idleWarning ? adminSessionCopy.idleWarning : adminSessionCopy.expiryWarning}
            <div className="mt-2">
              {idleWarning ? (
                <Button variant="secondary" size="sm" onClick={recordActivity}>
                  {adminSessionCopy.stay}
                </Button>
              ) : (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={() => setManualLock(true)}
                >
                  {adminSessionCopy.verifyNow}
                </Button>
              )}
            </div>
          </Alert>
        </div>
      )}
      <div inert={lock !== null} aria-hidden={lock !== null || undefined}>
        {children}
      </div>
      {lock && <LockDialog reason={lock} onVerified={unlock} onSignOut={() => void auth.signOut()} />}
    </>
  )
}

function LockDialog({ reason, onVerified, onSignOut }: { reason: Exclude<LockReason, null>; onVerified: () => void; onSignOut: () => void }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const textId = useId()
  useEffect(() => {
    const dialog = ref.current
    if (dialog && !dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal()
      else dialog.setAttribute('open', '')
    }
  }, [])
  const idle = reason === 'idle'
  return (
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      aria-describedby={textId}
      // The lock cannot be dismissed without verifying or signing out.
      onCancel={(event) => event.preventDefault()}
      className="m-auto w-[calc(100%-2rem)] max-w-md rounded-card border border-border bg-surface p-0 text-text shadow-overlay"
    >
      <div className="flex flex-col gap-4 p-5">
        <h2 id={titleId} className="flex items-center gap-2 text-section-heading">
          <LockKeyhole aria-hidden="true" size={20} />
          {idle ? adminSessionCopy.idleTitle : adminSessionCopy.expiredTitle}
        </h2>
        <p id={textId} className="text-body">
          {idle ? adminSessionCopy.idleText : adminSessionCopy.expiredText}
        </p>
        <AdminMfa onVerified={onVerified} />
        <div>
          <Button variant="ghost" size="sm" onClick={onSignOut}>
            {adminSessionCopy.signOut}
          </Button>
        </div>
      </div>
    </dialog>
  )
}
