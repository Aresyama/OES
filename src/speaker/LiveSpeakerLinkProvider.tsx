import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { useConferenceAccess } from '../access/conferenceAccessContext'
import { useRequiredLiveAuth } from '../auth/LiveAuthContext'
import { useOwnProfile } from '../state/contexts'
import { SpeakerLinkContext, type DisclosureResult, type SpeakerLinkValue } from './speakerLinkContext'

interface Loaded {
  identity: string
  status: 'none' | 'linked' | 'error'
  speakerId: string | null
  published: boolean
  disclosure: boolean
}

const asLink = (data: unknown): Omit<Loaded, 'identity'> => {
  if (!data || typeof data !== 'object') return { status: 'none', speakerId: null, published: false, disclosure: false }
  const d = data as Record<string, unknown>
  return {
    status: 'linked',
    speakerId: typeof d.speaker_id === 'string' ? d.speaker_id : null,
    published: d.published === true,
    disclosure: d.directory_disclosure === true,
  }
}

const reasons = ['directory_required', 'speaker_unpublished', 'not_eligible'] as const

/**
 * The signed-in attendee's own speaker association (live mode). Read through
 * `my_speaker_link`, which answers only for a currently eligible attendee, and
 * kept in memory only. Reloaded when the account, conference, eligibility or
 * own profile changes (ending directory participation also ends speaker
 * identification in the database).
 */
export function LiveSpeakerLinkProvider({ conferenceId, children }: { conferenceId: string; children: ReactNode }) {
  const auth = useRequiredLiveAuth()
  const access = useConferenceAccess()?.access ?? 'checking'
  const { version } = useOwnProfile()
  const userId = auth.status === 'signed-in' ? (auth.user?.id ?? null) : null
  const client = auth.client
  const identity = `${conferenceId}:${userId ?? 'guest'}`
  const eligible = Boolean(userId) && access === 'eligible'
  const [loaded, setLoaded] = useState<Loaded | null>(null)
  const [pending, setPending] = useState(false)
  const [nonce, setNonce] = useState(0)
  const request = useRef(0)

  useEffect(() => {
    if (!eligible) return
    const id = ++request.current
    void Promise.resolve(client.rpc('my_speaker_link', { p_conference_id: conferenceId }))
      .then(({ data, error }) => {
        if (id !== request.current) return
        setLoaded(error ? { identity, status: 'error', speakerId: null, published: false, disclosure: false } : { identity, ...asLink(data) })
      })
      .catch(() => {
        if (id === request.current) setLoaded({ identity, status: 'error', speakerId: null, published: false, disclosure: false })
      })
  }, [client, conferenceId, identity, eligible, version, nonce])

  const refresh = useCallback(() => setNonce((n) => n + 1), [])

  const setDisclosure = useCallback(
    async (enabled: boolean): Promise<DisclosureResult> => {
      setPending(true)
      try {
        const { error } = await client.rpc('set_speaker_directory_disclosure', { p_conference_id: conferenceId, p_enabled: enabled })
        if (error) {
          const hint = (error as { hint?: string }).hint
          refresh()
          return { ok: false, reason: (reasons as readonly string[]).includes(hint ?? '') ? (hint as (typeof reasons)[number]) : 'failed' }
        }
        setLoaded((prev) => (prev && prev.identity === identity ? { ...prev, disclosure: enabled } : prev))
        return { ok: true }
      } catch {
        return { ok: false, reason: 'failed' }
      } finally {
        setPending(false)
      }
    },
    [client, conferenceId, identity, refresh],
  )

  const current = eligible && loaded?.identity === identity ? loaded : null
  const value = useMemo<SpeakerLinkValue>(
    () => ({
      status: !eligible ? 'none' : (current?.status ?? 'checking'),
      speakerId: current?.speakerId ?? null,
      published: current?.published ?? false,
      disclosure: current?.disclosure ?? false,
      pending,
      refresh,
      setDisclosure,
    }),
    [eligible, current, pending, refresh, setDisclosure],
  )
  return <SpeakerLinkContext.Provider value={value}>{children}</SpeakerLinkContext.Provider>
}
