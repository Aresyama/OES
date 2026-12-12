import { CircleAlert, LoaderCircle, Star } from 'lucide-react'
import { useState } from 'react'
import { attendeeDisplayName } from '../../data/selectors'
import type { AttendeeProfile } from '../../data/types'
import { useOwnProfile, useSavedContacts } from '../../state/contexts'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { cn } from '../../lib/cn'
import { removeSavedCopy } from '../../content/savedPeopleCopy'

interface Props {
  profile: AttendeeProfile
  /** icon: compact star for directory cards; full: labeled button for the profile page. */
  variant?: 'icon' | 'full'
}

/**
 * Save or remove an attendee from Saved People. Shared state keeps every
 * instance (list, Saved People, profile page) in sync. Shown only while
 * Saved People is available and never for the viewer's own profile.
 * Removing someone with a private note asks for confirmation first.
 */
export function SaveStarButton({ profile, variant = 'icon' }: Props) {
  const saved = useSavedContacts()
  const own = useOwnProfile().profile
  const [confirming, setConfirming] = useState(false)
  if (saved.status !== 'ready' || profile.id === own?.id) return null

  const name = attendeeDisplayName(profile)
  const isSaved = saved.isSaved(profile.id)
  const pending = saved.isPending(profile.id)
  const entry = saved.contacts.get(profile.id)
  const error = saved.failure?.profileId === profile.id ? saved.failure.message : null
  const label = pending ? (isSaved ? `Saving ${name}…` : `Removing ${name}…`) : isSaved ? `Remove ${name} from Saved People` : `Save ${name}`

  const activate = () => {
    if (pending) return
    if (!isSaved) saved.save(profile)
    else if (entry?.note) setConfirming(true)
    else void saved.remove(profile, entry?.noteVersion ?? 0)
  }
  const icon = pending ? (
    <LoaderCircle aria-hidden="true" size={20} className="animate-spin motion-reduce:animate-none" />
  ) : (
    <Star aria-hidden="true" size={20} fill={isSaved ? 'currentColor' : 'none'} />
  )

  return (
    <>
      {variant === 'icon' ? (
        <button
          type="button"
          aria-label={label}
          title={label}
          aria-busy={pending || undefined}
          aria-disabled={pending || undefined}
          onClick={activate}
          className={cn(
            'inline-flex size-11 shrink-0 items-center justify-center rounded-button text-brand transition-colors hover:bg-hover active:bg-selected',
            isSaved && 'bg-brand-subtle',
          )}
        >
          {icon}
        </button>
      ) : (
        <div className="flex flex-col items-start gap-1.5">
          <Button variant={isSaved ? 'secondary' : 'primary'} aria-busy={pending || undefined} aria-disabled={pending || undefined} icon={icon} onClick={activate}>
            {pending ? (isSaved ? 'Saving…' : 'Removing…') : isSaved ? 'Remove from Saved People' : 'Save person'}
            <span className="sr-only">: {name}</span>
          </Button>
          {isSaved && !pending && <p className="text-meta">In your Saved People. Only you can see this.</p>}
        </div>
      )}
      {variant === 'full' && error && <ErrorText message={error} />}
      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        title={removeSavedCopy.title}
        description={
          <>
            <p className="font-semibold">{name}</p>
            <p>{removeSavedCopy.text}</p>
          </>
        }
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirming(false)}>
              {removeSavedCopy.keep}
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirming(false)
                void saved.remove(profile, entry?.noteVersion ?? 0)
              }}
            >
              {removeSavedCopy.remove}
            </Button>
          </>
        }
      />
    </>
  )
}

function ErrorText({ message }: { message: string }) {
  return (
    <p className="flex items-start gap-1.5 text-label text-error">
      <CircleAlert aria-hidden="true" size={16} className="mt-0.5 shrink-0" />
      <span>{message}</span>
    </p>
  )
}

/** The last failed save or removal for this person (cards show it below their content). */
export function SaveFailureMessage({ profileId }: { profileId: string }) {
  const { failure } = useSavedContacts()
  return failure?.profileId === profileId ? <ErrorText message={failure.message} /> : null
}
