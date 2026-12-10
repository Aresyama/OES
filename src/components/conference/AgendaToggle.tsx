import { BookmarkCheck, BookmarkPlus, CircleAlert, LoaderCircle } from 'lucide-react'
import { agendaConnected } from '../../config/features'
import type { Session } from '../../data/types'
import { useContext } from 'react'
import { ContentStatusContext, useAgenda } from '../../state/contexts'
import { Button } from '../ui/Button'

interface AgendaToggleProps {
  session: Session
  size?: 'sm' | 'md'
  fullWidth?: boolean
}

/** Add/remove control. Reads shared agenda state, so every instance stays in sync. */
export function AgendaToggle(props: AgendaToggleProps) {
  // While showing information saved for offline use, agenda changes are not offered (no offline writes).
  const offline = Boolean(useContext(ContentStatusContext)?.offlineSavedAt)
  if (!agendaConnected || offline) return null
  return <AgendaToggleControl {...props} />
}

function AgendaToggleControl({ session, size = 'sm', fullWidth }: AgendaToggleProps) {
  const { isSaved, isPending, toggle, failure } = useAgenda()
  const saved = isSaved(session.id)
  const pending = isPending(session.id)
  const label = pending ? (saved ? 'Saving…' : 'Removing…') : saved ? 'Remove from My Agenda' : 'Add to My Agenda'
  const error = failure?.sessionId === session.id ? failure.message : null
  return (
    <div className="flex flex-col items-start gap-1.5">
      <Button
        variant={saved ? 'secondary' : 'primary'}
        size={size}
        fullWidth={fullWidth}
        aria-busy={pending || undefined}
        aria-disabled={pending || undefined}
        icon={
          pending ? (
            <LoaderCircle aria-hidden="true" size={18} className="animate-spin motion-reduce:animate-none" />
          ) : saved ? (
            <BookmarkCheck aria-hidden="true" size={18} />
          ) : (
            <BookmarkPlus aria-hidden="true" size={18} />
          )
        }
        onClick={() => {
          if (!pending) toggle(session)
        }}
      >
        {label}
        <span className="sr-only">: {session.title}</span>
      </Button>
      {error && (
        <p className="flex items-start gap-1.5 text-label text-error">
          <CircleAlert aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
          <span>{error}</span>
        </p>
      )}
    </div>
  )
}
