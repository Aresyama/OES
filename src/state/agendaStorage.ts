import type { AttendeeProfile, PersonalAgendaEntry } from '../data/types'
import { storageKey } from '../lib/storage'
import { getStoredValue, setStoredValue } from './localStore'

/** Agenda entries are namespaced by conference and simulated user. */
export function agendaKey(conferenceId: string, userId: string): string {
  return storageKey('agenda', conferenceId, userId)
}

export function profileKey(conferenceId: string, userId: string): string {
  return storageKey('profile', conferenceId, userId)
}

export const demoSessionKey = storageKey('demo-session')
export const clockPreviewKey = storageKey('clock-preview')

export function loadAgendaEntries(conferenceId: string, userId: string): PersonalAgendaEntry[] {
  return getStoredValue<PersonalAgendaEntry[]>(agendaKey(conferenceId, userId)) ?? []
}

export function saveAgendaEntries(conferenceId: string, userId: string, entries: PersonalAgendaEntry[]): void {
  setStoredValue(agendaKey(conferenceId, userId), entries)
}

export function addAgendaEntry(conferenceId: string, userId: string, sessionId: string, now = new Date()): void {
  const entries = loadAgendaEntries(conferenceId, userId)
  if (entries.some((e) => e.sessionId === sessionId)) return
  saveAgendaEntries(conferenceId, userId, [
    ...entries,
    { conferenceId, userId, sessionId, addedAt: now.toISOString() },
  ])
}

export function removeAgendaEntry(conferenceId: string, userId: string, sessionId: string): void {
  saveAgendaEntries(
    conferenceId,
    userId,
    loadAgendaEntries(conferenceId, userId).filter((e) => e.sessionId !== sessionId),
  )
}

export function loadProfile(conferenceId: string, userId: string): AttendeeProfile | null {
  return getStoredValue<AttendeeProfile>(profileKey(conferenceId, userId))
}
