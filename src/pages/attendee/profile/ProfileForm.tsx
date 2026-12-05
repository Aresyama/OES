import { Save, Undo2 } from 'lucide-react'
import { useEffect, useState, type FormEvent } from 'react'
import { InterestsField } from '../../../components/conference/InterestsField'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { TextArea } from '../../../components/ui/TextArea'
import { TextInput } from '../../../components/ui/TextInput'
import { pageCopy } from '../../../content/pageCopy'
import type { AttendeeProfile } from '../../../data/types'
import { changedDetails, profileLimits, validateDraft, type DraftErrors, type ProfileDraft } from '../../../profile/profileFields'

const copy = pageCopy.profile

interface ProfileFormProps {
  profile: AttendeeProfile | null
  draft: ProfileDraft
  dirty: boolean
  onEdit: (changes: Partial<ProfileDraft>) => void
  onDiscard: () => void
  /** Resolves true once the server confirmed the save. */
  onSubmit: () => Promise<'saved' | 'failed' | 'ignored'>
  suggestions: readonly string[]
  readOnly: boolean
}

const textFields: ReadonlyArray<{ key: keyof ProfileDraft; label: string; max: number; required?: boolean; type?: string; hint?: string }> = [
  { key: 'firstName', label: 'First name', max: profileLimits.name, required: true },
  { key: 'lastName', label: 'Last name', max: profileLimits.name, required: true },
  { key: 'organization', label: 'Organization', max: profileLimits.organization },
  { key: 'title', label: 'Professional title', max: profileLimits.title },
]

/**
 * Professional details as an unsaved draft until "Save changes". Entered
 * values stay after a failed save; only changed fields are sent.
 */
export function ProfileForm({ profile, draft, dirty, onEdit, onDiscard, onSubmit, suggestions, readOnly }: ProfileFormProps) {
  const [errors, setErrors] = useState<DraftErrors>({})
  const [saving, setSaving] = useState(false)
  const [result, setResult] = useState<'saved' | 'failed' | null>(null)
  const [sharingEnded, setSharingEnded] = useState(false)
  const creating = profile === null
  // The database turns email sharing off when the shared address changes.
  const emailChangeEndsSharing = Boolean(profile?.showPublicEmail) && 'publicEmail' in changedDetails(profile, draft)

  // Warn before leaving the page with unsaved changes.
  useEffect(() => {
    if (!dirty) return
    const onBeforeUnload = (event: BeforeUnloadEvent) => event.preventDefault()
    window.addEventListener('beforeunload', onBeforeUnload)
    return () => window.removeEventListener('beforeunload', onBeforeUnload)
  }, [dirty])

  const edit = (changes: Partial<ProfileDraft>) => {
    setResult(null)
    setSharingEnded(false)
    onEdit(changes)
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    if (saving || readOnly) return
    const found = validateDraft(draft)
    setErrors(found)
    const first = Object.keys(found)[0]
    if (first) {
      document.querySelector<HTMLElement>(`[data-field="${first}"] input, [data-field="${first}"] textarea, [data-field="${first}"] button`)?.focus()
      return
    }
    if (!dirty) return
    setSaving(true)
    setResult(null)
    const ending = emailChangeEndsSharing
    const outcome = await onSubmit()
    setSaving(false)
    if (outcome !== 'ignored') setResult(outcome)
    setSharingEnded(outcome === 'saved' && ending)
  }

  const field = (key: keyof ProfileDraft) => ({
    value: draft[key] as string,
    error: errors[key],
    disabled: readOnly,
    onChange: (e: { target: { value: string } }) => edit({ [key]: e.target.value }),
  })

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4" aria-busy={saving || undefined}>
      <p className="text-meta">Fields marked * are required. Everything else is optional.</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {textFields.map((f) => (
          <div key={f.key} data-field={f.key}>
            <TextInput label={f.label} required={f.required} autoComplete="off" maxLength={f.max + 50} {...field(f.key)} />
          </div>
        ))}
      </div>
      <div data-field="bio">
        <TextArea
          label="Short biography"
          hint={`Up to ${profileLimits.bio} characters. ${draft.bio.length} of ${profileLimits.bio} used.`}
          maxLength={profileLimits.bio + 100}
          {...field('bio')}
        />
      </div>
      <div data-field="interests">
        <InterestsField
          value={draft.interests}
          onChange={(interests) => edit({ interests })}
          suggestions={suggestions}
          error={errors.interests}
          disabled={readOnly}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div data-field="websiteUrl">
          <TextInput label="Website URL" type="url" inputMode="url" placeholder="https://" autoComplete="off" {...field('websiteUrl')} />
        </div>
        <div data-field="linkedinUrl">
          <TextInput
            label="LinkedIn URL"
            type="url"
            inputMode="url"
            placeholder="https://www.linkedin.com/in/"
            autoComplete="off"
            {...field('linkedinUrl')}
          />
        </div>
      </div>
      <div data-field="publicEmail">
        <TextInput
          label="Contact email"
          type="email"
          hint="Optional and separate from your sign-in email. It is shared only if you turn on email sharing in Directory settings."
          autoComplete="off"
          {...field('publicEmail')}
        />
        {emailChangeEndsSharing && <p className="mt-2 text-label">{copy.emailChangeNotice}</p>}
      </div>

      {result === 'saved' && (
        <Alert tone="success" live>
          {creating ? copy.created : copy.saved}
          {sharingEnded && <span className="mt-1 block">{copy.emailSharingEnded}</span>}
        </Alert>
      )}
      {result === 'failed' && (
        <Alert tone="error" live>
          {copy.saveFailed}
        </Alert>
      )}
      {dirty && !readOnly && <p className="text-label">{copy.unsaved}</p>}

      {!readOnly && (
        <div className="flex flex-wrap gap-2">
          <Button type="submit" loading={saving} disabled={!dirty && !creating} icon={<Save aria-hidden="true" size={18} />}>
            {saving ? 'Saving…' : creating ? 'Create profile' : 'Save changes'}
          </Button>
          {dirty && (
            <Button
              variant="secondary"
              disabled={saving}
              icon={<Undo2 aria-hidden="true" size={18} />}
              onClick={() => {
                setErrors({})
                setResult(null)
                onDiscard()
              }}
            >
              Discard changes
            </Button>
          )}
        </div>
      )}
    </form>
  )
}
