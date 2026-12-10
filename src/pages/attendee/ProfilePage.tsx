import { RotateCcw, ShieldCheck, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useBlocker } from 'react-router'
import { AttendeeProfileView } from '../../components/conference/AttendeeProfileView'
import { SignInRequired } from '../../components/conference/SignInRequired'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Dialog } from '../../components/ui/Dialog'
import { PageHeader, SectionHeader } from '../../components/ui/Headers'
import { EmptyState, ErrorState, LoadingState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { pageCopy } from '../../content/pageCopy'
import { interestSuggestions } from '../../content/profileInterests'
import type { AttendeeProfile } from '../../data/types'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { changedDetails, emptyDraft, toDraft, type ProfileDraft } from '../../profile/profileFields'
import { bypassesUnsavedGuard } from '../../profile/unsavedGuard'
import { useAgenda, useAnnounce, useOwnProfile, useSignInPrompt } from '../../state/contexts'
import { DirectorySettings } from './profile/DirectorySettings'
import { ProfileForm } from './profile/ProfileForm'
import { SpeakerSection } from './profile/SpeakerSection'
import { useUnsavedWork } from '../../pwa/unsavedWork'

const copy = pageCopy.profile

type Edit = { base: AttendeeProfile | null; draft: ProfileDraft }

const sameDraft = (a: ProfileDraft, b: ProfileDraft) => JSON.stringify(a) === JSON.stringify(b)

/** The page body for one account in one conference (remounted on any switch). */
function ProfileEditor() {
  const conference = useConference()
  const own = useOwnProfile()
  const { profile, status, storage } = own
  const agenda = useAgenda()
  const announce = useAnnounce()
  const [edit, setEdit] = useState<Edit | null>(null)
  const [confirmRemove, setConfirmRemove] = useState(false)
  const [removing, setRemoving] = useState(false)
  const [removeFailed, setRemoveFailed] = useState(false)
  const [confirmReset, setConfirmReset] = useState(false)
  const restricted = status === 'restricted'

  const draft = edit?.draft ?? toDraft(profile)
  const dirty =
    edit !== null && (edit.base ? Object.keys(changedDetails(edit.base, edit.draft)).length > 0 : !sameDraft(edit.draft, emptyDraft))

  // In-app navigation away from unsaved edits asks first. Sign-out and account
  // switches are never held: they bypass the guard or remount this editor.
  const blocker = useBlocker(
    ({ currentLocation, nextLocation }) =>
      dirty && !restricted && currentLocation.pathname !== nextLocation.pathname && !bypassesUnsavedGuard(nextLocation.state),
  )
  const leaveBlocked = blocker.state === 'blocked'
  // An application update waits for unsaved edits and profile writes.
  useUnsavedWork((dirty && !restricted) || own.pending)

  const onEdit = (changes: Partial<ProfileDraft>) =>
    setEdit((prev) => ({ base: prev ? prev.base : profile, draft: { ...(prev?.draft ?? toDraft(profile)), ...changes } }))

  const onSubmit = async (): Promise<'saved' | 'failed' | 'ignored'> => {
    if (!edit) return 'ignored'
    const result = await own.saveDetails(changedDetails(edit.base, edit.draft))
    if (result.ok) {
      setEdit(null)
      announce(edit.base ? copy.saved : copy.created)
      return 'saved'
    }
    if (result.reason === 'stale' || result.reason === 'busy') return 'ignored'
    announce(copy.saveFailed)
    return 'failed'
  }

  const remove = async () => {
    setRemoving(true)
    setRemoveFailed(false)
    const result = await own.deleteProfile()
    setRemoving(false)
    if (result.ok) {
      setEdit(null)
      setConfirmRemove(false)
      announce(copy.removed)
    } else if (result.reason === 'failed' || result.reason === 'denied') {
      setRemoveFailed(true)
    }
  }

  // Signed in but never verified, and nothing to clean up.
  if (restricted && !profile) {
    return <IneligibleProfile />
  }

  return (
    <div className="flex flex-col gap-8">
      {storage === 'device' && (
        <Alert tone="warning" title="Use fictional information only">
          This is a prototype. Do not enter real personal information. Nothing here is sent to a server.
        </Alert>
      )}
      {restricted && (
        <Alert tone="warning" title={copy.restrictedTitle}>
          {copy.restrictedText}
        </Alert>
      )}
      {own.stale && (
        <Alert tone="warning">
          We couldn't refresh your profile. Showing the last version loaded.{' '}
          <button type="button" className="font-semibold underline underline-offset-2" onClick={own.refresh}>
            Try again
          </button>
        </Alert>
      )}
      {!profile && <p className="text-body">{copy.noProfile}</p>}

      <SpeakerSection draft={draft} onCopy={onEdit} readOnly={restricted} />

      <DirectorySettings dirty={dirty} />

      <section aria-labelledby="profile-edit" className="flex flex-col gap-4">
        <SectionHeader
          id="profile-edit"
          title="Professional information"
          description="Only what you enter here can be shared, and only if you include your profile in the directory."
        />
        <ProfileForm
          profile={profile}
          draft={draft}
          dirty={dirty}
          onEdit={onEdit}
          onDiscard={() => setEdit(null)}
          onSubmit={onSubmit}
          suggestions={interestSuggestions(conference.slug)}
          readOnly={restricted}
        />
      </section>

      {profile && (
        <section aria-labelledby="profile-preview" className="flex flex-col gap-3">
          <SectionHeader
            id="profile-preview"
            title="Preview"
            description={
              profile.directoryOptIn
                ? 'This is what other verified attendees see in the directory. Unsaved changes are not included.'
                : 'This is what other verified attendees would see if you include your profile in the directory. Right now your profile is private.'
            }
          />
          <Card>
            <AttendeeProfileView profile={profile} headingLevel={3} />
          </Card>
        </section>
      )}

      {profile && (
        <section aria-labelledby="profile-remove" className="flex flex-col gap-3 border-t border-border pt-6">
          <SectionHeader
            id="profile-remove"
            title="Remove my profile"
            description="Deletes your professional profile for this conference and removes it from the attendee directory. Your account, conference registration and personal agenda are not affected."
          />
          <div>
            <Button variant="danger" icon={<Trash2 aria-hidden="true" size={18} />} onClick={() => setConfirmRemove(true)}>
              Remove my profile
            </Button>
          </div>
        </section>
      )}

      {storage !== 'device' && (
        <p className="border-t border-border pt-6 text-meta">
          To review or remove your data for any conference, including conferences that have ended,{' '}
          <Link to="/account/data" className="font-semibold underline underline-offset-2">
            open Your conference data
          </Link>
          .
        </p>
      )}

      {storage === 'device' && own.reset && (
        <section aria-labelledby="profile-reset" className="flex flex-col gap-3 border-t border-border pt-6">
          <SectionHeader
            id="profile-reset"
            title="Reset demo data"
            description="Restore the original fictional profile and clear demo agenda selections for this conference."
          />
          <div>
            <Button variant="secondary" icon={<RotateCcw aria-hidden="true" size={18} />} onClick={() => setConfirmReset(true)}>
              Reset demo data
            </Button>
          </div>
        </section>
      )}

      <Dialog
        open={leaveBlocked}
        onClose={() => blocker.reset?.()}
        title={copy.unsaved}
        description={copy.unsavedLeaveText}
        footer={
          <>
            <Button variant="secondary" onClick={() => blocker.reset?.()}>
              Continue editing
            </Button>
            <Button
              variant="danger"
              onClick={() => {
                setEdit(null)
                blocker.proceed?.()
              }}
            >
              Discard changes
            </Button>
          </>
        }
      />

      <Dialog
        open={confirmRemove}
        onClose={() => {
          if (!removing) setConfirmRemove(false)
        }}
        title="Remove your conference profile?"
        description="Your professional profile for this conference will be deleted and removed from the attendee directory. This cannot be undone."
        footer={
          <>
            <Button variant="secondary" disabled={removing} onClick={() => setConfirmRemove(false)}>
              Cancel
            </Button>
            <Button variant="danger" loading={removing} onClick={() => void remove()}>
              Remove profile
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <p className="text-body">
            Your MeetCairn account, your verified registration and your personal agenda stay as they are. This does not delete
            your account.
          </p>
          {removeFailed && (
            <Alert tone="error" live>
              {copy.removeFailed}
            </Alert>
          )}
        </div>
      </Dialog>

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
                own.reset?.()
                agenda.clear()
                setEdit(null)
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

function IneligibleProfile() {
  const { openAccount } = useSignInPrompt()
  return (
    <EmptyState
      icon={<ShieldCheck size={24} />}
      title="Profiles are available to verified attendees"
      description={copy.ineligibleText}
      action={
        <Button variant="secondary" onClick={openAccount}>
          Account and registration
        </Button>
      }
    />
  )
}

export function ProfilePage() {
  const conference = useConference()
  const own = useOwnProfile()
  useDocumentTitle(copy.title, conference.shortName)

  let body
  if (own.status === 'guest') {
    body = <SignInRequired title={copy.signInTitle} description={copy.signInText} promptTitle={copy.signInTitle} />
  } else if (own.status === 'checking') {
    body = <LoadingState label="Loading your profile" />
  } else if (own.status === 'error') {
    body = <ErrorState title={copy.loadFailed} description="Check your connection and try again." onRetry={own.refresh} />
  } else {
    body = <ProfileEditor key={own.identity} />
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title={copy.title}
        eyebrow={
          own.storage === 'device' ? (
            <span>
              <Badge tone="warning">Demo profile (simulated)</Badge>
            </span>
          ) : undefined
        }
        description={
          own.storage === 'device'
            ? 'Changes are stored only in this browser for the demo account.'
            : 'Your professional profile for this conference. Creating one is optional.'
        }
      />
      {body}
    </div>
  )
}
