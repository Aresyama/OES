import { useEffect } from 'react'
import { useBlocker } from 'react-router'
import { bypassesUnsavedGuard } from '../../profile/unsavedGuard'
import { useUnsavedWork } from '../../pwa/unsavedWork'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'

/**
 * Warns before leaving a form with unsaved changes (in-app navigation and
 * closing the tab). Navigations marked to bypass the guard (sign-out and
 * other security transitions) are never blocked.
 */
export function UnsavedChangesGuard({
  when,
  description = 'You have unsaved changes on this page. If you leave now, they will be lost.',
}: {
  when: boolean
  description?: string
}) {
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      when && currentLocation.pathname !== nextLocation.pathname && !bypassesUnsavedGuard(nextLocation.state),
  )
  // Application updates wait too.
  useUnsavedWork(when)
  useEffect(() => {
    if (!when) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault()
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [when])
  return (
    <Dialog
      open={blocker.state === 'blocked'}
      onClose={() => blocker.reset?.()}
      title="Leave without saving?"
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={() => blocker.reset?.()}>
            Stay on this page
          </Button>
          <Button variant="danger" onClick={() => blocker.proceed?.()}>
            Leave without saving
          </Button>
        </>
      }
    />
  )
}
