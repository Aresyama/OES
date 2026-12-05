import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import type { AccessState } from '../access/conferenceAccessContext'
import { OWN_PROFILE_COLUMNS, toOwnProfile, type OwnProfileRow } from '../data/liveMappers'
import type { AttendeeProfile } from '../data/types'
import type { TypedSupabaseClient } from '../lib/supabase'
import type { TablesUpdate } from '../types/database.generated'
import type { ProfileStatus, ProfileValue, ProfileWriteResult } from '../state/contexts'
import type { ProfileDetails } from './profileFields'

export const PROFILE_STALE_MS = 60_000

const INSUFFICIENT_PRIVILEGE = '42501'

interface Options {
  client: TypedSupabaseClient | null
  conferenceId: string
  userId: string | null
  access: AccessState
  /** The database refused a write: eligibility may have changed. */
  onDenied: () => void
}

interface ServerState {
  key: string
  /** undefined until the first successful load; null when no profile exists. */
  profile: AttendeeProfile | null | undefined
  failed: boolean
  stale: boolean
}

type WriteOutcome = { profile: AttendeeProfile | null } | { error: 'failed' | 'denied' }

type ProfileUpdate = Omit<TablesUpdate<'attendee_profiles'>, 'id' | 'user_id' | 'conference_id' | 'directory_consent_at' | 'photo_url' | 'created_at' | 'updated_at'>

function toColumns(changes: Partial<ProfileDetails>): ProfileUpdate {
  const row: ProfileUpdate = {}
  if ('firstName' in changes) row.first_name = changes.firstName
  if ('lastName' in changes) row.last_name = changes.lastName
  if ('organization' in changes) row.organization = changes.organization
  if ('title' in changes) row.professional_title = changes.title
  if ('bio' in changes) row.biography = changes.bio
  if ('interests' in changes) row.interests = changes.interests
  if ('websiteUrl' in changes) row.website_url = changes.websiteUrl
  if ('linkedinUrl' in changes) row.linkedin_url = changes.linkedinUrl
  if ('publicEmail' in changes) row.public_email = changes.publicEmail
  return row
}

const failure = (error: { code?: string } | null): WriteOutcome => ({
  error: error?.code === INSUFFICIENT_PRIVILEGE ? 'denied' : 'failed',
})

/**
 * The signed-in person's own attendee profile for one conference
 * (`attendee_profiles`, owner-only RLS), using the publishable key and the
 * person's session only. Writes wait for the server (no optimistic state):
 * the returned row becomes the confirmed profile. One write runs at a time.
 * Responses for a previous account or conference are discarded, and nothing
 * is stored in the browser.
 */
export function useLiveProfile({ client, conferenceId, userId, access, onDenied }: Options): Omit<ProfileValue, 'storage'> {
  const key = userId ? `${conferenceId}:${userId}` : ''
  const [server, setServer] = useState<ServerState | null>(null)
  const [pendingKey, setPendingKey] = useState<string | null>(null)
  const [version, setVersion] = useState(0)
  const generation = useRef(0)
  const loadSeq = useRef(0)
  const writing = useRef(false)
  const lastLoadAt = useRef(0)
  const onDeniedRef = useRef(onDenied)
  useEffect(() => {
    onDeniedRef.current = onDenied
  }, [onDenied])

  const select = useCallback(
    () =>
      client!
        .from('attendee_profiles')
        .select(OWN_PROFILE_COLUMNS)
        .eq('conference_id', conferenceId)
        .eq('user_id', userId!)
        .maybeSingle(),
    [client, conferenceId, userId],
  )

  const load = useCallback(() => {
    if (!client || !userId) return
    const gen = generation.current
    const seq = ++loadSeq.current
    const settle = (profile: AttendeeProfile | null | undefined) => {
      // Only the newest load for the current account applies; a write in progress decides instead.
      if (gen !== generation.current || seq !== loadSeq.current || writing.current) return
      if (profile !== undefined) {
        lastLoadAt.current = Date.now()
        setServer({ key, profile, failed: false, stale: false })
      } else {
        setServer((prev) =>
          prev && prev.key === key && prev.profile !== undefined
            ? { ...prev, stale: true }
            : { key, profile: undefined, failed: true, stale: false },
        )
      }
    }
    select().then(
      ({ data, error }) => settle(error ? undefined : data ? toOwnProfile(data as OwnProfileRow) : null),
      () => settle(undefined),
    )
  }, [client, userId, key, select])

  useEffect(() => {
    generation.current += 1
    writing.current = false
    lastLoadAt.current = 0
    load()
  }, [load])

  useEffect(() => {
    if (!userId) return
    const onVisible = () => {
      if (document.visibilityState !== 'hidden' && Date.now() - lastLoadAt.current >= PROFILE_STALE_MS) load()
    }
    const onOnline = () => load()
    document.addEventListener('visibilitychange', onVisible)
    window.addEventListener('online', onOnline)
    return () => {
      document.removeEventListener('visibilitychange', onVisible)
      window.removeEventListener('online', onOnline)
    }
  }, [userId, load])

  const current = server && server.key === key ? server : null
  const profile = current?.profile ?? null
  const latest = useRef(profile)
  useEffect(() => {
    latest.current = profile
  }, [profile])

  const run = useCallback(
    async (op: () => Promise<WriteOutcome>): Promise<ProfileWriteResult> => {
      if (!client || !userId) return { ok: false, reason: 'stale' }
      if (writing.current) return { ok: false, reason: 'busy' }
      const gen = generation.current
      writing.current = true
      setPendingKey(key)
      let outcome: WriteOutcome
      try {
        outcome = await op()
      } catch {
        outcome = { error: 'failed' }
      }
      if (gen !== generation.current) return { ok: false, reason: 'stale' }
      writing.current = false
      setPendingKey(null)
      if ('error' in outcome) {
        // Reconcile with the server; the outcome of a lost response is unknown.
        load()
        if (outcome.error === 'denied') onDeniedRef.current()
        return { ok: false, reason: outcome.error }
      }
      lastLoadAt.current = Date.now()
      setServer({ key, profile: outcome.profile, failed: false, stale: false })
      setVersion((v) => v + 1)
      return { ok: true }
    },
    [client, userId, key, load],
  )

  const reread = useCallback(async (): Promise<WriteOutcome> => {
    const { data, error } = await select()
    return error ? { error: 'failed' } : { profile: data ? toOwnProfile(data as OwnProfileRow) : null }
  }, [select])

  const update = useCallback(
    async (row: ProfileUpdate, confirm?: (p: AttendeeProfile) => boolean): Promise<WriteOutcome> => {
      const own = latest.current
      if (!own) return { error: 'failed' }
      const { data, error } = await client!
        .from('attendee_profiles')
        .update(row)
        .eq('id', own.id)
        .eq('user_id', userId!)
        .select(OWN_PROFILE_COLUMNS)
        .maybeSingle()
      if (error) return failure(error)
      // No row updated: Row Level Security refused it (eligibility is required to edit).
      if (!data) return { error: 'denied' }
      const next = toOwnProfile(data as OwnProfileRow)
      return confirm && !confirm(next) ? { error: 'failed' } : { profile: next }
    },
    [client, userId],
  )

  const withdraw = useCallback(async (): Promise<WriteOutcome> => {
    const { error } = await client!.rpc('withdraw_directory_consent', { p_conference_id: conferenceId })
    return error ? failure(error) : reread()
  }, [client, conferenceId, reread])

  const eligible = access === 'eligible'

  const saveDetails = useCallback(
    (changes: Partial<ProfileDetails>) =>
      run(async () => {
        const own = latest.current
        if (own) return Object.keys(changes).length ? update(toColumns(changes)) : { profile: own }
        const { data, error } = await client!
          .from('attendee_profiles')
          .insert({
            ...toColumns(changes),
            first_name: changes.firstName ?? '',
            last_name: changes.lastName ?? '',
            conference_id: conferenceId,
            user_id: userId!,
          })
          .select(OWN_PROFILE_COLUMNS)
          .single()
        return error || !data ? failure(error) : { profile: toOwnProfile(data as OwnProfileRow) }
      }),
    [run, update, client, conferenceId, userId],
  )

  const setDirectoryConsent = useCallback(
    (enabled: boolean) =>
      run(() => (enabled ? update({ directory_opt_in: true }, (p) => p.directoryOptIn) : withdraw())),
    [run, update, withdraw],
  )

  const setEmailConsent = useCallback(
    (enabled: boolean) =>
      run(() =>
        enabled
          ? update({ show_public_email: true }, (p) => p.showPublicEmail)
          : // Without eligibility, ordinary updates are refused; the withdrawal RPC still works.
            eligible
            ? update({ show_public_email: false }, (p) => !p.showPublicEmail)
            : withdraw(),
      ),
    [run, update, withdraw, eligible],
  )

  const deleteProfile = useCallback(
    () =>
      run(async () => {
        const own = latest.current
        if (!own) return { profile: null }
        const { error } = await client!.from('attendee_profiles').delete().eq('id', own.id).eq('user_id', userId!)
        if (error) return failure(error)
        const check = await reread()
        // Deleted or already gone; anything else means the deletion did not happen.
        return 'profile' in check && check.profile ? { error: 'failed' } : check
      }),
    [run, client, userId, reread],
  )

  const status: ProfileStatus = !userId
    ? 'guest'
    : access === 'checking' || access === 'guest' || (!current?.failed && current?.profile === undefined)
      ? 'checking'
      : current?.failed
        ? 'error'
        : eligible
          ? 'ready'
          : 'restricted'

  return useMemo(
    () => ({
      status,
      profile: userId ? profile : null,
      identity: key,
      pending: pendingKey !== null && pendingKey === key,
      stale: current?.stale ?? false,
      refresh: load,
      saveDetails,
      setDirectoryConsent,
      setEmailConsent,
      deleteProfile,
      version,
    }),
    [status, userId, profile, key, pendingKey, current?.stale, load, saveDetails, setDirectoryConsent, setEmailConsent, deleteProfile, version],
  )
}
