import { Link2, Link2Off, Search } from 'lucide-react'
import { useId, useState, type FormEvent } from 'react'
import { Alert } from '../../components/ui/Alert'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { TextInput } from '../../components/ui/TextInput'
import type { SpeakerLink, SpeakerLinkCandidate } from '../api'
import { useAdminConference, useAdminLoad, useAdminSession } from '../context'
import { classifyAdminError } from '../errors'
import { ConfirmDialog, LoadGate } from './common'

const LINK_HINTS = new Set(['speaker_not_found', 'attendee_not_eligible', 'speaker_already_linked', 'account_already_linked', 'link_changed'])

function linkErrorMessage(error: unknown): string {
  const hint = (error as { hint?: string } | null)?.hint ?? ''
  if (hint === 'not_authorized') {
    return 'You do not have administrator access to do this. Your verification may have expired. Reload the page to verify again.'
  }
  const classified = classifyAdminError(error)
  return LINK_HINTS.has(hint) || classified.kind !== 'unknown' ? classified.message : 'The change could not be saved. Try again.'
}

const display = (p: { name: string | null; email: string | null }) => p.name ?? p.email ?? 'Registration without a name'

/**
 * Optional link between this speaker record and a verified, currently
 * eligible attendee account of the same conference. Every change is
 * explicit and confirmed by the database; nothing is matched by name, and a
 * link never grants eligibility, consent or administrator access.
 */
export function SpeakerAccountLink({ speakerId, speakerName }: { speakerId: string; speakerName: string }) {
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  const headingId = useId()
  const state = useAdminLoad(() => api.listSpeakerLinks(conference.id), [api, conference.id])
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<SpeakerLinkCandidate[] | null>(null)
  const [searching, setSearching] = useState(false)
  const [chosen, setChosen] = useState<SpeakerLinkCandidate | null>(null)
  const [removing, setRemoving] = useState<SpeakerLink | null>(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [flash, setFlash] = useState<string | null>(null)

  const search = async (event: FormEvent) => {
    event.preventDefault()
    setFlash(null)
    setError(null)
    if (query.trim().length < 2) {
      setError('Enter at least two characters of a name or email address.')
      return
    }
    setSearching(true)
    try {
      setResults(await api.findSpeakerLinkCandidates(conference.id, query.trim()))
    } catch (e) {
      setError(linkErrorMessage(e))
    } finally {
      setSearching(false)
    }
  }

  const confirmLink = async () => {
    if (!chosen || busy) return
    setBusy(true)
    setError(null)
    try {
      await api.linkSpeaker(conference.id, speakerId, chosen.registrant_id)
      await state.reload()
      setFlash(`Linked to ${display(chosen)}.`)
      setChosen(null)
      setResults(null)
      setQuery('')
    } catch (e) {
      setError(linkErrorMessage(e))
      await state.reload()
    } finally {
      setBusy(false)
    }
  }

  const confirmUnlink = async () => {
    if (!removing || busy) return
    setBusy(true)
    setError(null)
    try {
      await api.unlinkSpeaker(conference.id, speakerId, removing.linked_at)
      await state.reload()
      setFlash('Link removed.')
      setRemoving(null)
    } catch (e) {
      setError(linkErrorMessage(e))
      await state.reload()
    } finally {
      setBusy(false)
    }
  }

  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3 rounded-card border border-border bg-surface p-4 shadow-card md:p-5">
      <h2 id={headingId} className="text-section-heading">
        Linked attendee account
      </h2>
      <p className="text-meta">
        Optional. Linking lets this speaker see My Presentations in the attendee app and copy published speaker details into their own
        attendee profile. It does not register them, give access, or share anything in the directory. Only verified attendees can be
        linked, and you always choose the account yourself.
      </p>
      {flash && (
        <Alert tone="success" live>
          {flash}
        </Alert>
      )}
      {error && !chosen && !removing && (
        <Alert tone="error" live>
          {error}
        </Alert>
      )}
      <LoadGate state={state} label="linked account">
        {(links) => {
          const link = links.find((l) => l.speaker_id === speakerId) ?? null
          if (link) {
            return (
              <div className="flex flex-col gap-3">
                <div className="flex flex-col gap-1 rounded-card border border-border p-3">
                  <p className="text-card-heading break-words">{display(link)}</p>
                  {link.email && <p className="text-meta break-all">{link.email}</p>}
                  <div className="flex flex-wrap gap-2">
                    {link.eligible ? <Badge tone="success">Verified attendee</Badge> : <Badge tone="warning">Not currently eligible</Badge>}
                  </div>
                  {!link.eligible && (
                    <p className="text-meta">The account keeps the link, but linked features are hidden until its registration is eligible again.</p>
                  )}
                </div>
                <div>
                  <Button variant="secondary" icon={<Link2Off aria-hidden="true" size={18} />} onClick={() => setRemoving(link)}>
                    Remove link
                  </Button>
                </div>
                <p className="text-meta">To link a different account, remove this link first.</p>
              </div>
            )
          }
          return (
            <div className="flex flex-col gap-3">
              <p className="text-body">No account is linked.</p>
              <form role="search" className="flex flex-col gap-2 sm:flex-row sm:items-end" onSubmit={(e) => void search(e)}>
                <div className="flex-1">
                  <TextInput
                    label="Find a verified attendee"
                    hint="Search by registration name or email address."
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    autoComplete="off"
                  />
                </div>
                <Button type="submit" variant="secondary" icon={<Search aria-hidden="true" size={18} />} loading={searching}>
                  Search
                </Button>
              </form>
              {results && (
                <div className="flex flex-col gap-2">
                  <p role="status" className="text-meta">
                    {results.length === 0
                      ? 'No verified, currently eligible attendee matches. Attendees appear here after they sign in and verify their registration.'
                      : `${results.length} ${results.length === 1 ? 'match' : 'matches'}`}
                  </p>
                  <ul className="flex flex-col gap-2">
                    {results.map((c) => (
                      <li key={c.registrant_id} className="flex flex-col gap-2 rounded-card border border-border p-3 sm:flex-row sm:items-center sm:justify-between">
                        <div className="flex min-w-0 flex-col">
                          <span className="text-card-heading break-words">{display(c)}</span>
                          <span className="text-meta break-all">{c.email}</span>
                          {c.linked_speaker_id && <span className="text-meta">Already linked to another speaker</span>}
                        </div>
                        <Button
                          size="sm"
                          variant="secondary"
                          icon={<Link2 aria-hidden="true" size={16} />}
                          disabled={Boolean(c.linked_speaker_id)}
                          onClick={() => {
                            setError(null)
                            setChosen(c)
                          }}
                        >
                          Link <span className="sr-only">{display(c)}</span>
                        </Button>
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )
        }}
      </LoadGate>
      <ConfirmDialog
        open={chosen !== null}
        title="Link this account to the speaker?"
        description={chosen ? `${speakerName} will be linked to the attendee account registered as ${display(chosen)} (${chosen.email}).` : ''}
        confirmLabel="Link account"
        busy={busy}
        error={chosen ? error : null}
        onConfirm={() => void confirmLink()}
        onCancel={() => {
          setChosen(null)
          setError(null)
        }}
      >
        <p className="text-body">
          Check that this is the same person. The attendee will see My Presentations and can copy published speaker details into their
          own profile. Showing a speaker badge in the directory stays their own choice and is off.
        </p>
      </ConfirmDialog>
      <ConfirmDialog
        open={removing !== null}
        title="Remove the linked account?"
        description={removing ? `${speakerName} will no longer be linked to ${display(removing)}.` : ''}
        confirmLabel="Remove link"
        tone="danger"
        busy={busy}
        error={removing ? error : null}
        onConfirm={() => void confirmUnlink()}
        onCancel={() => {
          setRemoving(null)
          setError(null)
        }}
      >
        <p className="text-body">
          Their My Presentations page and any directory speaker badge disappear. The speaker profile and their attendee profile are kept.
        </p>
      </ConfirmDialog>
    </section>
  )
}
