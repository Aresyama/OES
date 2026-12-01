import { RotateCcw, Save } from 'lucide-react'
import { useState, type FormEvent } from 'react'
import { AttendeeProfileView } from '../../components/conference/AttendeeProfileView'
import { SignInRequired } from '../../components/conference/SignInRequired'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Checkbox } from '../../components/ui/Checkbox'
import { Dialog } from '../../components/ui/Dialog'
import { PageHeader, SectionHeader } from '../../components/ui/Headers'
import { TextArea } from '../../components/ui/TextArea'
import { TextInput } from '../../components/ui/TextInput'
import { useConference } from '../../conference/context'
import { pageCopy } from '../../content/pageCopy'
import type { AttendeeProfile } from '../../data/types'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { useAgenda, useAnnounce, useOwnProfile } from '../../state/contexts'

type Draft = {
  firstName: string
  lastName: string
  organization: string
  title: string
  bio: string
  interests: string
  websiteUrl: string
  linkedinUrl: string
  publicEmail: string
}

function toDraft(p: AttendeeProfile): Draft {
  return {
    firstName: p.firstName,
    lastName: p.lastName,
    organization: p.organization ?? '',
    title: p.title ?? '',
    bio: p.bio ?? '',
    interests: p.interests.join(', '),
    websiteUrl: p.websiteUrl ?? '',
    linkedinUrl: p.linkedinUrl ?? '',
    publicEmail: p.publicEmail ?? '',
  }
}

const emptyToNull = (v: string) => (v.trim() ? v.trim() : null)

function isHttpUrl(value: string): boolean {
  try {
    const url = new URL(value)
    return url.protocol === 'https:' || url.protocol === 'http:'
  } catch {
    return false
  }
}

function validate(d: Draft): Partial<Record<keyof Draft, string>> {
  const errors: Partial<Record<keyof Draft, string>> = {}
  if (!d.firstName.trim()) errors.firstName = 'Enter a first name.'
  if (!d.lastName.trim()) errors.lastName = 'Enter a last name.'
  if (d.websiteUrl.trim() && !isHttpUrl(d.websiteUrl.trim())) errors.websiteUrl = 'Enter a full web address starting with https://'
  if (d.linkedinUrl.trim() && !isHttpUrl(d.linkedinUrl.trim())) errors.linkedinUrl = 'Enter a full web address starting with https://'
  if (d.publicEmail.trim() && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(d.publicEmail.trim())) errors.publicEmail = 'Enter an email address like name@example.org.'
  if (d.bio.length > 500) errors.bio = 'Keep the biography under 500 characters.'
  return errors
}

function ProfileForm({ profile, onSave }: { profile: AttendeeProfile; onSave: (p: AttendeeProfile) => void }) {
  const [draft, setDraft] = useState(() => toDraft(profile))
  const [errors, setErrors] = useState<Partial<Record<keyof Draft, string>>>({})
  const field = (key: keyof Draft) => ({
    value: draft[key],
    error: errors[key],
    onChange: (e: { target: { value: string } }) => setDraft((d) => ({ ...d, [key]: e.target.value })),
  })

  function submit(event: FormEvent) {
    event.preventDefault()
    const found = validate(draft)
    setErrors(found)
    if (Object.keys(found).length > 0) {
      const first = Object.keys(found)[0]
      document.querySelector<HTMLElement>(`[data-field="${first}"] input, [data-field="${first}"] textarea`)?.focus()
      return
    }
    onSave({
      ...profile,
      firstName: draft.firstName.trim(),
      lastName: draft.lastName.trim(),
      organization: emptyToNull(draft.organization),
      title: emptyToNull(draft.title),
      bio: emptyToNull(draft.bio),
      interests: [...new Set(draft.interests.split(',').map((i) => i.trim()).filter(Boolean))],
      websiteUrl: emptyToNull(draft.websiteUrl),
      linkedinUrl: emptyToNull(draft.linkedinUrl),
      publicEmail: emptyToNull(draft.publicEmail),
    })
  }

  return (
    <form onSubmit={submit} noValidate className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <div data-field="firstName"><TextInput label="First name" required autoComplete="off" {...field('firstName')} /></div>
        <div data-field="lastName"><TextInput label="Last name" required autoComplete="off" {...field('lastName')} /></div>
        <div data-field="organization"><TextInput label="Organization" autoComplete="off" {...field('organization')} /></div>
        <div data-field="title"><TextInput label="Professional title" autoComplete="off" {...field('title')} /></div>
      </div>
      <div data-field="bio"><TextArea label="Short biography" hint="Up to 500 characters." {...field('bio')} /></div>
      <div data-field="interests"><TextInput label="Professional interests" hint="Separate interests with commas." autoComplete="off" {...field('interests')} /></div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div data-field="websiteUrl"><TextInput label="Website URL" type="url" inputMode="url" placeholder="https://" autoComplete="off" {...field('websiteUrl')} /></div>
        <div data-field="linkedinUrl"><TextInput label="LinkedIn URL" type="url" inputMode="url" placeholder="https://" autoComplete="off" {...field('linkedinUrl')} /></div>
      </div>
      <div data-field="publicEmail">
        <TextInput
          label="Public contact email"
          type="email"
          hint="Separate from any sign-in email. Shown only if you turn on the option below."
          autoComplete="off"
          {...field('publicEmail')}
        />
      </div>
      <div>
        <Button type="submit" icon={<Save aria-hidden="true" size={18} />}>
          Save profile
        </Button>
      </div>
    </form>
  )
}

export function ProfilePage() {
  const conference = useConference()
  const { profile, save, reset } = useOwnProfile()
  const agenda = useAgenda()
  const announce = useAnnounce()
  const [formKey, setFormKey] = useState(0)
  const [confirmReset, setConfirmReset] = useState(false)
  useDocumentTitle('My profile', conference.shortName)

  if (!profile) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title="My profile" />
        <SignInRequired
          title="Sign in to manage your profile."
          description="Your profile and directory settings are available to signed-in attendees."
          promptTitle="Sign in to manage your profile."
        />
      </div>
    )
  }

  const setConsent = (changes: Partial<AttendeeProfile>, message: string) => {
    save({ ...profile, ...changes })
    announce(message)
  }

  return (
    <div className="flex flex-col gap-8">
      <PageHeader
        title="My profile"
        eyebrow={
          <span>
            <Badge tone="warning">Demo profile (simulated)</Badge>
          </span>
        }
        description="Changes are stored only in this browser for the demo account."
      />
      <Alert tone="warning" title="Use fictional information only">
        This is a prototype. Do not enter real personal information. Nothing here is sent to a server.
      </Alert>

      <Card as="section" aria-labelledby="directory-settings" className="flex flex-col gap-4">
        <SectionHeader id="directory-settings" title="Directory settings" />
        <Checkbox
          checked={profile.directoryOptIn}
          onChange={(e) =>
            setConsent(
              { directoryOptIn: e.target.checked },
              e.target.checked ? 'Your profile is now included in the attendee directory.' : 'Your profile has been removed from the attendee directory.',
            )
          }
          label={pageCopy.profile.consentLabel}
          description={pageCopy.profile.consentDescription}
        />
        <Checkbox
          checked={profile.showPublicEmail}
          onChange={(e) =>
            setConsent(
              { showPublicEmail: e.target.checked },
              e.target.checked ? 'Your public contact email will be shown on your directory profile.' : 'Your public contact email is hidden.',
            )
          }
          label="Show my public contact email on my directory profile"
          description={
            profile.publicEmail
              ? 'Only the public contact email entered below is shown, never a sign-in email.'
              : 'Add a public contact email below for this option to have any effect.'
          }
        />
        <p role="status" className="text-label">
          Directory status: {profile.directoryOptIn ? 'Your profile is visible to other attendees.' : 'Your profile is not in the directory.'}
        </p>
      </Card>

      <section aria-labelledby="profile-edit" className="flex flex-col gap-4">
        <SectionHeader id="profile-edit" title="Profile details" />
        <ProfileForm
          key={formKey}
          profile={profile}
          onSave={(p) => {
            save(p)
            announce('Profile saved.')
          }}
        />
      </section>

      <section aria-labelledby="profile-preview" className="flex flex-col gap-3">
        <SectionHeader
          id="profile-preview"
          title="Preview"
          description={
            profile.directoryOptIn
              ? 'This is what other attendees see in the directory.'
              : 'This is what other attendees would see if you join the directory. Right now your profile is hidden.'
          }
        />
        <Card className={profile.directoryOptIn ? '' : 'opacity-90'}>
          <AttendeeProfileView profile={profile} headingLevel={3} />
        </Card>
      </section>

      <section aria-labelledby="profile-reset" className="flex flex-col gap-3 border-t border-border pt-6">
        <SectionHeader
          id="profile-reset"
          title="Reset demo data"
          description="Restore the original fictional profile and clear demo agenda selections for this conference."
        />
        <div>
          <Button variant="danger" icon={<RotateCcw aria-hidden="true" size={18} />} onClick={() => setConfirmReset(true)}>
            Reset demo data
          </Button>
        </div>
      </section>

      <Dialog
        open={confirmReset}
        onClose={() => setConfirmReset(false)}
        title="Reset demo data?"
        description="Your demo profile will return to its original values, directory participation will be turned off and all saved agenda sessions will be removed."
        footer={
          <>
            <Button variant="secondary" onClick={() => setConfirmReset(false)}>
              Cancel
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                reset()
                agenda.clear()
                setFormKey((k) => k + 1)
                setConfirmReset(false)
                announce('Demo data has been reset.')
              }}
            >
              Reset
            </Button>
          </>
        }
      />
    </div>
  )
}
