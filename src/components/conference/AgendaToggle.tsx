import { BookmarkCheck, BookmarkPlus } from 'lucide-react'
import type { Session } from '../../data/types'
import { useAgenda } from '../../state/contexts'
import { Button } from '../ui/Button'

interface AgendaToggleProps {
  session: Session
  size?: 'sm' | 'md'
  fullWidth?: boolean
}

/** Add/remove control. Reads shared agenda state, so every instance stays in sync. */
export function AgendaToggle({ session, size = 'sm', fullWidth }: AgendaToggleProps) {
  const { isSaved, toggle } = useAgenda()
  const saved = isSaved(session.id)
  return (
    <Button
      variant={saved ? 'secondary' : 'primary'}
      size={size}
      fullWidth={fullWidth}
      icon={saved ? <BookmarkCheck aria-hidden="true" size={18} /> : <BookmarkPlus aria-hidden="true" size={18} />}
      onClick={() => toggle(session)}
    >
      {saved ? 'Remove from My Agenda' : 'Add to My Agenda'}
      <span className="sr-only">: {session.title}</span>
    </Button>
  )
}
