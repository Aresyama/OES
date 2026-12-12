import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { attendeeDisplayName } from '../data/selectors'
import type { AttendeeProfile } from '../data/types'
import {
  SavedContactsContext,
  useAnnounce,
  useDirectory,
  type NoteSaveResult,
  type SavedContactEntry,
  type SavedContactsValue,
  type SavedRemoveResult,
} from '../state/contexts'
import { savedCopy } from '../content/savedPeopleCopy'
import type { SavedContactsApi } from './savedContactsApi'

interface Loaded {
  key: string
  contacts: ReadonlyMap<string, SavedContactEntry> | null
  failed: boolean
}

type Op = 'save' | 'remove'

/**
 * Saved People for the signed-in attendee, in memory only and keyed by
 * conference and account (nothing is written to browser storage or caches).
 * Entries are loaded after every successful directory load (entering
 * Attendees, periodic and return-to-tab refreshes, reconnect) and shown only
 * while the directory itself is ready: a failed load, a closed directory or
 * lost eligibility hides them until a later load succeeds. Saves and
 * removals are optimistic and reconciled with the server; a load that
 * started before a write finished is discarded and repeated, so an older
 * response never undoes a confirmed change.
 */
export function SavedContactsProvider({
  api,
  conferenceId,
  userId,
  storage,
  children,
}: {
  api: SavedContactsApi | null
  conferenceId: string
  userId: string | null
  storage: 'device' | 'account'
  children: ReactNode
}) {
  const directory = useDirectory()
  const announce = useAnnounce()
  const key = userId && api ? `${conferenceId}:${userId}` : ''
  const ready = directory.status === 'ready'
  const [loaded, setLoaded] = useState<Loaded>({ key: '', contacts: null, failed: false })
  const [pending, setPending] = useState<{ key: string; ops: ReadonlyMap<string, Op> }>({ key: '', ops: new Map() })
  const [failure, setFailure] = useState<{ key: string; profileId: string; message: string } | null>(null)
  const generation = useRef(0)
  const loading = useRef(false)
  const again = useRef(false)
  const writes = useRef(0)
  const inFlight = useRef(new Set<string>())
  const directoryRefresh = useRef(directory.refresh)
  const loadRef = useRef<() => void>(() => {})
  useEffect(() => {
    directoryRefresh.current = directory.refresh
  }, [directory.refresh])

  // Another account or conference, or the directory is no longer available:
  // forget everything (during render), including responses still on their way.
  const [synced, setSynced] = useState({ key, ready })
  if (synced.key !== key || synced.ready !== ready) {
    setSynced({ key, ready })
    setLoaded({ key, contacts: null, failed: false })
    setPending({ key, ops: new Map() })
    setFailure(null)
  }
  useEffect(() => {
    generation.current += 1
    loading.current = false
    again.current = false
    inFlight.current = new Set()
  }, [key, ready])

  const load = useCallback(() => {
    if (!api || !key || !ready) return
    if (loading.current) {
      again.current = true
      return
    }
    const gen = generation.current
    const writesAtStart = writes.current
    loading.current = true
    const settle = (apply: () => void) => {
      if (gen !== generation.current) return
      loading.current = false
      if (writes.current !== writesAtStart || inFlight.current.size > 0) again.current = true
      else apply()
      if (again.current && inFlight.current.size === 0) {
        again.current = false
        loadRef.current()
      }
    }
    api.list(conferenceId).then(
      (result) =>
        settle(() => {
          if (result.status === 'ok') {
            setLoaded({ key, contacts: new Map(result.contacts.map((c) => [c.profileId, c])), failed: false })
          } else {
            // Closed or no longer eligible: the directory load reports which.
            setLoaded({ key, contacts: null, failed: false })
            directoryRefresh.current()
          }
        }),
      () => settle(() => setLoaded({ key, contacts: null, failed: true })),
    )
  }, [api, key, ready, conferenceId])

  useEffect(() => {
    loadRef.current = load
  }, [load])

  // Ride along with every successful directory load.
  const directoryLoadedAt = directory.lastUpdated?.getTime() ?? 0
  useEffect(() => {
    if (ready) load()
  }, [ready, directoryLoadedAt, load])

  const current = loaded.key === key ? loaded : null
  const visibleIds = useMemo(() => new Set(directory.profiles.map((p) => p.id)), [directory.profiles])
  const contacts = useMemo(() => {
    const map = new Map<string, SavedContactEntry>()
    if (!ready || !current?.contacts) return map
    for (const [id, entry] of current.contacts) if (visibleIds.has(id)) map.set(id, entry)
    return map
  }, [ready, current, visibleIds])
  const ops = pending.key === key ? pending.ops : null

  const setOp = useCallback(
    (profileId: string, op: Op | null) =>
      setPending((prev) => {
        const next = new Map(prev.key === key ? prev.ops : [])
        if (op) next.set(profileId, op)
        else next.delete(profileId)
        return { key, ops: next }
      }),
    [key],
  )
  const confirm = useCallback(
    (profileId: string, entry: SavedContactEntry | null) =>
      setLoaded((prev) => {
        if (prev.key !== key || !prev.contacts) return prev
        const next = new Map(prev.contacts)
        if (entry) next.set(profileId, entry)
        else next.delete(profileId)
        return { ...prev, contacts: next }
      }),
    [key],
  )

  /** Starts a write; returns a finisher that ignores results from an earlier context. */
  const begin = useCallback(
    (id: string) => {
      const gen = generation.current
      inFlight.current.add(id)
      writes.current += 1
      return <T,>(apply: () => T, ignored: T): T => {
        if (gen !== generation.current) return ignored
        inFlight.current.delete(id)
        writes.current += 1
        const result = apply()
        if (again.current && inFlight.current.size === 0) {
          again.current = false
          loadRef.current()
        }
        return result
      }
    },
    [],
  )

  const reconcile = useCallback((reason: string) => {
    if (reason === 'denied' || reason === 'closed' || reason === 'unavailable') directoryRefresh.current()
    again.current = true
  }, [])

  const save = useCallback(
    (profile: AttendeeProfile) => {
      if (!api || !key || !ready || inFlight.current.has(profile.id)) return
      const name = attendeeDisplayName(profile)
      setOp(profile.id, 'save')
      setFailure(null)
      const finish = begin(profile.id)
      const fail = (message: string) => {
        setFailure({ key, profileId: profile.id, message })
        announce(message)
      }
      api.save(conferenceId, profile.id).then(
        (result) =>
          finish(() => {
            setOp(profile.id, null)
            if (result.status === 'ok') {
              confirm(profile.id, result.value)
              announce(savedCopy.saved(name))
              return
            }
            fail(result.status === 'invalid' ? savedCopy.self : result.status === 'unavailable' ? savedCopy.unavailable : savedCopy.saveFailed)
            reconcile(result.status)
          }, undefined),
        () =>
          finish(() => {
            setOp(profile.id, null)
            fail(savedCopy.saveFailed)
            reconcile('failed')
          }, undefined),
      )
    },
    [api, key, ready, conferenceId, setOp, begin, confirm, announce, reconcile],
  )

  const remove = useCallback(
    async (profile: AttendeeProfile, expectedNoteVersion: number): Promise<SavedRemoveResult> => {
      if (!api || !key || !ready || inFlight.current.has(profile.id)) return 'failed'
      const name = attendeeDisplayName(profile)
      setOp(profile.id, 'remove')
      setFailure(null)
      const finish = begin(profile.id)
      let result
      try {
        result = await api.remove(conferenceId, profile.id, expectedNoteVersion)
      } catch {
        result = null
      }
      return finish((): SavedRemoveResult => {
        setOp(profile.id, null)
        if (result?.status === 'ok') {
          confirm(profile.id, null)
          announce(savedCopy.removed(name))
          return 'ok'
        }
        const status = result?.status ?? 'failed'
        reconcile(status)
        if (status === 'conflict') {
          setFailure({ key, profileId: profile.id, message: savedCopy.conflict })
          announce(savedCopy.conflict)
          return 'conflict'
        }
        setFailure({ key, profileId: profile.id, message: savedCopy.removeFailed })
        announce(savedCopy.removeFailed)
        return 'failed'
      }, 'failed')
    },
    [api, key, ready, conferenceId, setOp, begin, confirm, announce, reconcile],
  )

  const saveNote = useCallback(
    async (profileId: string, text: string, expectedVersion: number): Promise<NoteSaveResult> => {
      const noteKey = `note:${profileId}`
      if (!api || !key || !ready || inFlight.current.has(noteKey)) return { ok: false, reason: 'failed' }
      const finish = begin(noteKey)
      let result
      try {
        result = await api.setNote(conferenceId, profileId, text, expectedVersion)
      } catch {
        result = null
      }
      return finish((): NoteSaveResult => {
        if (result?.status === 'ok') {
          confirm(profileId, result.value)
          return { ok: true, contact: result.value }
        }
        const status = result?.status ?? 'failed'
        reconcile(status)
        return { ok: false, reason: status === 'closed' ? 'denied' : status }
      }, { ok: false, reason: 'denied' })
    },
    [api, key, ready, conferenceId, begin, confirm, reconcile],
  )

  const status = !key || !ready ? 'unavailable' : current?.contacts ? 'ready' : current?.failed ? 'error' : 'loading'

  const value = useMemo<SavedContactsValue>(
    () => ({
      status,
      identity: key,
      contacts,
      isSaved: (id) => {
        const op = ops?.get(id)
        return op ? op === 'save' : contacts.has(id)
      },
      isPending: (id) => Boolean(ops?.has(id)),
      save,
      remove,
      saveNote,
      refresh: load,
      failure: failure && failure.key === key ? { profileId: failure.profileId, message: failure.message } : null,
      storage,
    }),
    [status, key, contacts, ops, save, remove, saveNote, load, failure, storage],
  )
  return <SavedContactsContext.Provider value={value}>{children}</SavedContactsContext.Provider>
}
