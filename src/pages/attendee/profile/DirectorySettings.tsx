import { useState } from 'react'
import { AttendeeProfileView } from '../../../components/conference/AttendeeProfileView'
import { Alert } from '../../../components/ui/Alert'
import { Button } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { Checkbox } from '../../../components/ui/Checkbox'
import { Dialog } from '../../../components/ui/Dialog'
import { SectionHeader } from '../../../components/ui/Headers'
import { pageCopy } from '../../../content/pageCopy'
import { isPublishable, visibleFieldLabels } from '../../../profile/profileFields'
import { useAnnounce, useOwnProfile, type ProfileWriteResult } from '../../../state/contexts'

const copy = pageCopy.profile

type Message = { tone: 'success' | 'error'; text: string } | null

/**
 * Directory and contact-email consent, separate from profile saves so a
 * stale form can never restore a withdrawn consent. Both reflect only what
 * the server confirmed; publishing first shows what becomes visible.
 */
export function DirectorySettings({ dirty }: { dirty: boolean }) {
  const { profile, status, pending, setDirectoryConsent, setEmailConsent } = useOwnProfile()
  const announce = useAnnounce()
  const [confirming, setConfirming] = useState(false)
  const [busy, setBusy] = useState<'directory' | 'email' | null>(null)
  const [message, setMessage] = useState<Message>(null)
  const restricted = status === 'restricted'
  const listed = Boolean(profile?.directoryOptIn)
  const sharing = Boolean(profile?.showPublicEmail)

  const act = async (kind: 'directory' | 'email', run: () => Promise<ProfileWriteResult>, success: string) => {
    setBusy(kind)
    setMessage(null)
    const result = await run()
    setBusy(null)
    if (result.ok) {
      setMessage({ tone: 'success', text: success })
      announce(success)
      return true
    }
    if (result.reason === 'failed' || result.reason === 'denied') {
      setMessage({ tone: 'error', text: copy.consentFailed })
      announce(copy.consentFailed)
    }
    return false
  }

  const directoryHint = !profile
    ? 'Create your profile first. First and last names are required.'
    : restricted && !listed
      ? null
      : !listed && dirty
        ? 'Save or discard your profile changes first.'
        : !listed && !isPublishable(profile)
          ? 'Complete the required fields in your profile and save them first.'
          : null
  const directoryDisabled = !profile || pending || busy !== null || (!listed && (restricted || dirty || !isPublishable(profile)))

  const emailHint = !profile?.publicEmail
    ? 'Add a contact email to your profile and save it to use this option.'
    : !listed
      ? 'Include your profile in the attendee directory to use this option.'
      : !sharing && dirty
        ? 'Save or discard your profile changes first.'
        : null
  const emailDisabled =
    !profile || pending || busy !== null || restricted || (!sharing && (!listed || !profile.publicEmail || dirty))

  return (
    <Card as="section" aria-labelledby="directory-settings" className="flex flex-col gap-4">
      <SectionHeader id="directory-settings" title="Directory settings" />
      <p role="status" className="text-card-heading">
        {listed ? copy.visible : copy.private}
      </p>

      <Checkbox
        checked={listed}
        disabled={directoryDisabled}
        aria-busy={busy === 'directory' || undefined}
        onChange={(e) => {
          if (e.target.checked) {
            setMessage(null)
            setConfirming(true)
          } else {
            void act('directory', () => setDirectoryConsent(false), copy.withdrawn)
          }
        }}
        label={copy.consentLabel}
        description={
          <>
            {copy.consentDescription}
            {directoryHint && <span className="mt-1 block font-semibold">{directoryHint}</span>}
            {busy === 'directory' && <span className="mt-1 block font-semibold">Updating…</span>}
          </>
        }
      />
      <Checkbox
        checked={sharing}
        disabled={emailDisabled}
        aria-busy={busy === 'email' || undefined}
        onChange={(e) =>
          void act('email', () => setEmailConsent(e.target.checked), e.target.checked ? copy.emailShared : copy.emailHidden)
        }
        label={copy.emailConsentLabel}
        description={
          <>
            {copy.emailConsentDescription}
            {emailHint && <span className="mt-1 block font-semibold">{emailHint}</span>}
            {busy === 'email' && <span className="mt-1 block font-semibold">Updating…</span>}
          </>
        }
      />
      {message && (
        <Alert tone={message.tone} live>
          {message.text}
        </Alert>
      )}

      <Dialog
        open={confirming}
        onClose={() => {
          if (busy === null) setConfirming(false)
        }}
        title="Include your profile in the attendee directory?"
        description={copy.consentDescription}
        footer={
          <>
            <Button variant="secondary" disabled={busy !== null} onClick={() => setConfirming(false)}>
              Cancel
            </Button>
            <Button
              loading={busy === 'directory'}
              onClick={async () => {
                if (await act('directory', () => setDirectoryConsent(true), copy.published)) setConfirming(false)
              }}
            >
              Include my profile
            </Button>
          </>
        }
      >
        {profile && (
          <div className="flex flex-col gap-3">
            <p className="text-label">Other verified attendees will see:</p>
            <ul className="list-disc pl-5 text-body">
              {visibleFieldLabels(profile).map((label) => (
                <li key={label}>{label}</li>
              ))}
            </ul>
            <p className="text-meta">Your contact email is not shared unless you turn on email sharing separately.</p>
            <Card>
              <AttendeeProfileView profile={{ ...profile, showPublicEmail: false }} headingLevel={3} />
            </Card>
            {message?.tone === 'error' && <Alert tone="error">{message.text}</Alert>}
          </div>
        )}
      </Dialog>
    </Card>
  )
}
