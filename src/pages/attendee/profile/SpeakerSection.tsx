import { ClipboardCopy, Mic } from 'lucide-react'
import { useState } from 'react'
import { Alert } from '../../../components/ui/Alert'
import { Button, ButtonLink } from '../../../components/ui/Button'
import { Card } from '../../../components/ui/Card'
import { Checkbox } from '../../../components/ui/Checkbox'
import { Dialog } from '../../../components/ui/Dialog'
import { SectionHeader } from '../../../components/ui/Headers'
import { useConference } from '../../../conference/context'
import { conferencePath, entityPath } from '../../../conference/paths'
import type { ProfileDraft } from '../../../profile/profileFields'
import { copyFieldLabels, speakerCopyProposals, type CopyField, type CopyProposal } from '../../../speaker/copySpeaker'
import { useSpeakerLink, type DisclosureResult } from '../../../speaker/speakerLinkContext'
import { useAnnounce, useConferenceData, useOwnProfile } from '../../../state/contexts'
import { speakerSectionCopy } from '../../../speaker/copy'


const disclosureErrors: Record<Exclude<DisclosureResult, { ok: true }>['reason'], string> = {
  directory_required: 'Include your profile in the attendee directory first.',
  speaker_unpublished: 'Your speaker profile is not published yet.',
  not_eligible: 'This setting is available to verified attendees.',
  failed: "We couldn't change this setting. Try again.",
}

/**
 * Shown only to an eligible attendee whose account the organizers linked to
 * a speaker record. Speaker and attendee profiles stay separate: copying
 * fills the unsaved attendee draft only, and the directory preference is a
 * separate, default-off choice.
 */
export function SpeakerSection({ draft, onCopy, readOnly }: { draft: ProfileDraft; onCopy: (changes: Partial<ProfileDraft>) => void; readOnly: boolean }) {
  const conference = useConference()
  const index = useConferenceData()
  const link = useSpeakerLink()
  const { profile } = useOwnProfile()
  const announce = useAnnounce()
  const [review, setReview] = useState<CopyProposal[] | null>(null)
  const [selected, setSelected] = useState<Set<CopyField>>(new Set())
  const [nothingToCopy, setNothingToCopy] = useState(false)
  const [disclosureMessage, setDisclosureMessage] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  if (link.status !== 'linked') return null
  const speaker = link.speakerId ? index.speakersById.get(link.speakerId) : undefined
  const listed = Boolean(profile?.directoryOptIn)

  const startCopy = () => {
    if (!speaker) return
    const proposals = speakerCopyProposals(speaker, draft)
    setNothingToCopy(proposals.length === 0)
    if (proposals.length === 0) return
    setSelected(new Set(proposals.filter((p) => !p.replaces).map((p) => p.field)))
    setReview(proposals)
  }

  const applyCopy = () => {
    if (!review) return
    const changes: Partial<ProfileDraft> = {}
    for (const p of review) if (selected.has(p.field)) changes[p.field] = p.value
    setReview(null)
    if (Object.keys(changes).length === 0) return
    onCopy(changes)
    announce(speakerSectionCopy.copied)
  }

  const toggleDisclosure = async (enabled: boolean) => {
    setDisclosureMessage(null)
    const result = await link.setDisclosure(enabled)
    const text = result.ok
      ? enabled
        ? 'Other verified attendees now see that you are a speaker.'
        : 'Your speaker badge is no longer shown in the directory.'
      : disclosureErrors[result.reason]
    setDisclosureMessage({ tone: result.ok ? 'success' : 'error', text })
    announce(text)
  }

  const disclosureHint = !speaker
    ? 'Available once your speaker profile is published.'
    : !listed
      ? 'Include your profile in the attendee directory first. Your contact email is never shared by this setting.'
      : 'This does not share your contact email or change your speaker profile.'

  return (
    <section aria-labelledby="profile-speaker" className="flex flex-col gap-3">
      <SectionHeader id="profile-speaker" title={speakerSectionCopy.heading} description="Your speaker profile and your attendee profile are separate. Organizers manage your speaker profile." />
      <Card className="flex flex-col gap-4">
        {!speaker && (
          <Alert tone="info" title="Your speaker profile is not published yet">
            Speaker features appear here once the organizers publish it.
          </Alert>
        )}
        <div className="flex flex-wrap gap-2">
          {speaker && (
            <ButtonLink variant="secondary" icon={<Mic aria-hidden="true" size={18} />} to={entityPath.speaker(conference.slug, speaker.id)}>
              View my speaker profile
            </ButtonLink>
          )}
          <ButtonLink variant="secondary" to={conferencePath(conference.slug, 'myPresentations')}>
            My Presentations
          </ButtonLink>
          {speaker && !readOnly && (
            <Button variant="secondary" icon={<ClipboardCopy aria-hidden="true" size={18} />} onClick={startCopy}>
              Use speaker information in my attendee profile
            </Button>
          )}
        </div>
        {nothingToCopy && (
          <p role="status" className="text-meta">
            Your attendee profile draft already matches your published speaker information.
          </p>
        )}
        {!readOnly && (
          <div className="flex flex-col gap-2 border-t border-border pt-4">
            <Checkbox
              label={speakerSectionCopy.disclosureLabel}
              description={
                <>
                  {speakerSectionCopy.disclosureText} {disclosureHint}
                </>
              }
              checked={link.disclosure}
              disabled={link.pending || (!link.disclosure && (!speaker || !listed))}
              onChange={(e) => void toggleDisclosure(e.target.checked)}
            />
            {disclosureMessage && (
              <Alert tone={disclosureMessage.tone} live>
                {disclosureMessage.text}
              </Alert>
            )}
          </div>
        )}
      </Card>

      <Dialog
        open={review !== null}
        onClose={() => setReview(null)}
        title="Use speaker information"
        description="Choose what to copy into your attendee profile draft. Nothing is saved or published until you review the form and choose Save changes."
        footer={
          <>
            <Button variant="secondary" onClick={() => setReview(null)}>
              Cancel
            </Button>
            <Button onClick={applyCopy} disabled={selected.size === 0}>
              Copy selected
            </Button>
          </>
        }
      >
        <fieldset className="flex flex-col gap-3">
          <legend className="sr-only">Fields to copy</legend>
          {review?.map((p) => (
            <Checkbox
              key={p.field}
              label={copyFieldLabels[p.field]}
              description={
                <>
                  <span className="line-clamp-3 whitespace-pre-line">{p.value}</span>
                  {p.replaces && <span className="block font-semibold">Replaces what you entered.</span>}
                  {p.shortened && <span className="block">Shortened to fit the attendee profile limit.</span>}
                </>
              }
              checked={selected.has(p.field)}
              onChange={(e) =>
                setSelected((prev) => {
                  const next = new Set(prev)
                  if (e.target.checked) next.add(p.field)
                  else next.delete(p.field)
                  return next
                })
              }
            />
          ))}
        </fieldset>
      </Dialog>
    </section>
  )
}
