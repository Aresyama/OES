import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import type { AdminApi, ConferenceRow } from './api'
import { classifyAdminError, type AdminError } from './errors'

export interface AdminAssignment {
  conferenceId: string
  organizationId: string | null
  slug: string | null
  name: string | null
  status: string | null
  startDate: string | null
  endDate: string | null
}

export interface AdminSessionValue {
  api: AdminApi
  userId: string
  email: string | null
  assignments: AdminAssignment[]
  /** Organizations in which this account may create conferences (trusted grant). */
  creatorOrganizations: string[]
  /** Reloads assignments, for example after creating a conference. */
  reloadAssignments: () => Promise<void>
  signOut: () => void
}

export const AdminSessionContext = createContext<AdminSessionValue | null>(null)

export function useAdminSession(): AdminSessionValue {
  const value = useContext(AdminSessionContext)
  if (!value) throw new Error('useAdminSession must be used inside the administration area')
  return value
}

export interface AdminConferenceValue {
  conference: ConferenceRow
  /** Replaces the conference after a confirmed save. */
  setConference: (row: ConferenceRow) => void
  reload: () => Promise<void>
}

export const AdminConferenceContext = createContext<AdminConferenceValue | null>(null)

export function useAdminConference(): AdminConferenceValue {
  const value = useContext(AdminConferenceContext)
  if (!value) throw new Error('useAdminConference must be used inside a conference administration route')
  return value
}

export type LoadState<T> =
  | { status: 'loading'; data: null; error: null }
  | { status: 'ready'; data: T; error: null }
  | { status: 'error'; data: null; error: AdminError }

const sameDeps = (a: readonly unknown[], b: readonly unknown[]) => a.length === b.length && a.every((v, i) => Object.is(v, b[i]))

/**
 * Loads administrative data into component memory only. Results that arrive
 * after the inputs changed (another conference) are ignored. `reload` keeps
 * the current data visible while refreshing and resolves when it finishes.
 */
export function useAdminLoad<T>(load: () => Promise<T>, deps: readonly unknown[]) {
  const [state, setState] = useState<LoadState<T>>({ status: 'loading', data: null, error: null })
  const [prevDeps, setPrevDeps] = useState(deps)
  const [attempt, setAttempt] = useState(0)
  const latest = useRef(load)
  const waiting = useRef<Array<() => void>>([])

  if (!sameDeps(prevDeps, deps)) {
    setPrevDeps(deps)
    setState({ status: 'loading', data: null, error: null })
  }

  useEffect(() => {
    latest.current = load
  })

  useEffect(() => {
    let active = true
    latest
      .current()
      .then(
        (data) => active && setState({ status: 'ready', data, error: null }),
        (error: unknown) => active && setState({ status: 'error', data: null, error: classifyAdminError(error) }),
      )
      .finally(() => {
        const resolvers = waiting.current
        waiting.current = []
        resolvers.forEach((resolve) => resolve())
      })
    return () => {
      active = false
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prevDeps, attempt])

  const reload = useCallback(
    () =>
      new Promise<void>((resolve) => {
        waiting.current.push(resolve)
        setAttempt((n) => n + 1)
      }),
    [],
  )

  const setData = useCallback((update: (current: T) => T) => {
    setState((prev) => (prev.status === 'ready' ? { ...prev, data: update(prev.data) } : prev))
  }, [])

  return { ...state, reload, setData }
}
