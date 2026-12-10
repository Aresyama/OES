import { useEffect, type ReactNode } from 'react'
import { useBlocker } from 'react-router'
import { Alert } from '../../components/ui/Alert'
import { Badge, type BadgeTone } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Dialog } from '../../components/ui/Dialog'
import { ErrorState, LoadingState } from '../../components/ui/States'
import { bypassesUnsavedGuard } from '../../profile/unsavedGuard'
import { useUnsavedWork } from '../../pwa/unsavedWork'
import type { AdminError } from '../errors'
import type { LoadState } from '../context'

export function PublicationBadge({ status }: { status: string }) {
  const tones: Record<string, [BadgeTone, string]> = {
    published: ['success', 'Published'],
    draft: ['neutral', 'Draft'],
    archived: ['warning', 'Archived'],
  }
  const [tone, label] = tones[status] ?? ['neutral', status]
  return <Badge tone={tone}>{label}</Badge>
}

interface ConfirmDialogProps {
  open: boolean
  title: string
  description: ReactNode
  confirmLabel: string
  tone?: 'default' | 'danger'
  busy?: boolean
  error?: string | null
  onConfirm: () => void
  onCancel: () => void
  children?: ReactNode
}

export function ConfirmDialog({ open, title, description, confirmLabel, tone = 'default', busy, error, onConfirm, onCancel, children }: ConfirmDialogProps) {
  return (
    <Dialog
      open={open}
      onClose={() => !busy && onCancel()}
      title={title}
      description={description}
      footer={
        <>
          <Button variant="secondary" onClick={onCancel} disabled={busy}>
            Cancel
          </Button>
          <Button variant={tone === 'danger' ? 'danger' : 'primary'} onClick={onConfirm} loading={busy}>
            {confirmLabel}
          </Button>
        </>
      }
    >
      {children}
      {error && (
        <Alert tone="error" live>
          {error}
        </Alert>
      )}
    </Dialog>
  )
}

/** Loading and error presentation for useAdminLoad results. */
export function LoadGate<T>({ state, label, children }: { state: LoadState<T> & { reload: () => void }; label: string; children: (data: T) => ReactNode }) {
  if (state.status === 'loading') return <LoadingState label={`Loading ${label}`} />
  if (state.status === 'error') {
    return <ErrorState title={`The ${label} could not be loaded`} description={state.error.message} onRetry={() => void state.reload()} />
  }
  return <>{children(state.data)}</>
}

export function ErrorAlert({ error }: { error: AdminError | string | null }) {
  if (!error) return null
  return (
    <Alert tone="error" live>
      {typeof error === 'string' ? error : error.message}
    </Alert>
  )
}

/**
 * Warns before leaving a form with unsaved changes (in-app navigation and
 * closing the tab). Navigations marked to bypass the guard (sign-out and
 * other security transitions) are never blocked.
 */
export function UnsavedChangesGuard({ when }: { when: boolean }) {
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
      description="You have unsaved changes on this page. If you leave now, they will be lost."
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

export function Flash({ message }: { message: string | null }) {
  if (!message) return null
  return (
    <Alert tone="success" live>
      {message}
    </Alert>
  )
}

export function PageIntro({ title, description, action }: { title: string; description?: ReactNode; action?: ReactNode }) {
  return (
    <header className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
      <div className="flex min-w-0 flex-col gap-1">
        <h1 className="text-page-title">{title}</h1>
        {description && <div className="text-secondary">{description}</div>}
      </div>
      {action && <div className="flex shrink-0 flex-wrap gap-2">{action}</div>}
    </header>
  )
}
