import { useId, useState } from 'react'
import { noteCopy } from '../../content/savedPeopleCopy'
import { NOTE_MAX_LENGTH, normalizeNote, noteLength } from '../../directory/savedContactsApi'
import { cn } from '../../lib/cn'
import { useAnnounce, useSavedContacts, type SavedContactEntry } from '../../state/contexts'
import { Alert } from '../ui/Alert'
import { Button } from '../ui/Button'
import { Dialog } from '../ui/Dialog'
import { controlClasses } from '../ui/fieldStyles'
import { UnsavedChangesGuard } from './UnsavedChangesGuard'

interface Props {
  profileId: string
  name: string
  contact: SavedContactEntry
  /** Called after a confirmed save or delete, or on Cancel. */
  onClose: (result: 'saved' | 'deleted' | 'canceled') => void
}

/**
 * Plain-text private note editor (1,000 characters). Saving is explicit and
 * confirmed by the server with the note version it started from, so an edit
 * made on another device is never silently overwritten. The draft lives only
 * in this component's memory: it survives a failed save, and is discarded
 * when the person or the owner's access goes away (the editor unmounts).
 */
export function PrivateNoteEditor({ profileId, name, contact, onClose }: Props) {
  const saved = useSavedContacts()
  const announce = useAnnounce()
  const id = useId()
  const [draft, setDraft] = useState(contact.note ?? '')
  const [baseVersion, setBaseVersion] = useState(contact.noteVersion)
  const [conflict, setConflict] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<{ message: string; validation: boolean } | null>(null)
  const [confirmDelete, setConfirmDelete] = useState(false)

  const length = noteLength(draft)
  const over = length > NOTE_MAX_LENGTH
  const changedElsewhere = conflict && contact.noteVersion !== baseVersion
  const dirty = normalizeNote(draft) !== (contact.note ?? null) || changedElsewhere
  const remaining = NOTE_MAX_LENGTH - length
  const threshold = over ? 'Over the character limit.' : remaining <= 100 ? `${remaining} characters left.` : ''

  const submit = async (text: string) => {
    if (busy) return
    if (noteLength(text) > NOTE_MAX_LENGTH) {
      setError({ message: noteCopy.tooLong(noteLength(text)), validation: true })
      return
    }
    setBusy(true)
    setError(null)
    // After a conflict the person has seen the latest version: saving again replaces it.
    const expected = changedElsewhere ? contact.noteVersion : baseVersion
    const result = await saved.saveNote(profileId, text, expected)
    setBusy(false)
    if (result.ok) {
      const deleted = result.contact.note === null
      announce(deleted ? noteCopy.deleted : noteCopy.saved)
      setBaseVersion(result.contact.noteVersion)
      setConflict(false)
      onClose(deleted ? 'deleted' : 'saved')
      return
    }
    const message =
      result.reason === 'conflict'
        ? noteCopy.conflict
        : result.reason === 'unavailable'
          ? noteCopy.unavailable
          : result.reason === 'denied'
            ? noteCopy.denied
            : result.reason === 'invalid'
              ? noteCopy.tooLong(noteLength(text))
              : noteCopy.failed
    if (result.reason === 'conflict') setConflict(true)
    setError({ message, validation: result.reason === 'invalid' })
    announce(message)
  }

  const describedBy = [`${id}-help`, `${id}-count`, error && `${id}-error`].filter(Boolean).join(' ')
  return (
    <form
      className="flex flex-col gap-3"
      aria-label={`Private note about ${name}`}
      onSubmit={(event) => {
        event.preventDefault()
        void submit(draft)
      }}
    >
      <UnsavedChangesGuard when={dirty} description={noteCopy.unsavedLeave} />
      <div className="flex flex-col gap-1.5">
        <label htmlFor={id} className="text-label">
          {noteCopy.label}
        </label>
        <div id={`${id}-help`} className="text-meta">
          <p>{noteCopy.help}</p>
          <p>{noteCopy.caution}</p>
        </div>
        <textarea
          id={id}
          rows={5}
          value={draft}
          aria-invalid={over || error?.validation || undefined}
          aria-describedby={describedBy}
          onChange={(event) => setDraft(event.target.value)}
          className={cn(controlClasses, 'py-2.5')}
        />
        <p id={`${id}-count`} className={cn('text-meta', over && 'font-semibold text-error')}>
          {length.toLocaleString('en-US')} of {NOTE_MAX_LENGTH.toLocaleString('en-US')} characters
        </p>
        <p className="sr-only" aria-live="polite">
          {threshold}
        </p>
      </div>
      {error && (
        <div id={`${id}-error`}>
          <Alert tone="error">{error.message}</Alert>
        </div>
      )}
      {changedElsewhere && (
        <div className="rounded-card border border-border bg-bg p-3">
          <p className="text-label">Latest saved version</p>
          <p className="text-body whitespace-pre-wrap break-words">{contact.note ?? 'No note (deleted on another device).'}</p>
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="submit" loading={busy}>
          Save note
        </Button>
        <Button variant="secondary" disabled={busy} onClick={() => onClose('canceled')}>
          Cancel
        </Button>
        {contact.note && (
          <Button variant="danger" disabled={busy} onClick={() => setConfirmDelete(true)}>
            Delete note
          </Button>
        )}
      </div>
      <Dialog
        open={confirmDelete}
        onClose={() => setConfirmDelete(false)}
        title={noteCopy.deleteTitle}
        description={noteCopy.deleteText}
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmDelete(false)}>
              Keep note
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setConfirmDelete(false)
                void submit('')
              }}
            >
              Delete note
            </Button>
          </>
        }
      />
    </form>
  )
}
