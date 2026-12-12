import type { TypedSupabaseClient } from '../lib/supabase'

/** A saved directory listing: only its opaque listing id and the owner's own note. */
export interface SavedContact {
  profileId: string
  note: string | null
  noteVersion: number
}

export const NOTE_MAX_LENGTH = 1000

/** Characters as the database counts them (code points, not UTF-16 units). */
export const noteLength = (text: string): number => Array.from(text).length

export type SavedListResult = { status: 'ok'; contacts: SavedContact[] } | { status: 'denied' } | { status: 'closed' }

/**
 * - denied: the caller is no longer an eligible attendee.
 * - closed: the organizers closed the directory.
 * - unavailable: the person is no longer visible in the directory (or the entry is gone).
 * - conflict: the note changed on another device since it was loaded.
 * - invalid: refused input (too long, not plain text, own profile).
 */
export type SavedWriteFailure = 'denied' | 'closed' | 'unavailable' | 'conflict' | 'invalid'

export type SavedWriteResult<T> = { status: 'ok'; value: T } | { status: SavedWriteFailure }

/**
 * Saved People operations for the signed-in account. Transport failures
 * reject; refusals by the server resolve with a reason. Nothing is cached.
 */
export interface SavedContactsApi {
  list(conferenceId: string): Promise<SavedListResult>
  save(conferenceId: string, profileId: string): Promise<SavedWriteResult<SavedContact>>
  /** Removes the entry and its note; refused as a conflict when the note version changed. */
  remove(conferenceId: string, profileId: string, expectedNoteVersion: number | null): Promise<SavedWriteResult<boolean>>
  /** Empty text deletes the note. */
  setNote(conferenceId: string, profileId: string, note: string, expectedVersion: number): Promise<SavedWriteResult<SavedContact>>
}

/** Same normalization as the database: surrounding whitespace removed, blank means no note. */
export function normalizeNote(text: string): string | null {
  const trimmed = text.replace(/^[ \t\r\n]+|[ \t\r\n]+$/g, '')
  return trimmed === '' ? null : trimmed
}

const HINTS: Record<string, SavedWriteFailure> = {
  not_eligible: 'denied',
  not_authorized: 'denied',
  directory_closed: 'closed',
  unavailable: 'unavailable',
  not_saved: 'unavailable',
  note_conflict: 'conflict',
  note_too_long: 'invalid',
  note_invalid: 'invalid',
  cannot_save_self: 'invalid',
}

export class SavedContactsError extends Error {
  constructor() {
    super('Saved People request failed')
    this.name = 'SavedContactsError'
  }
}

type Row = { attendee_profile_id: string; note: string | null; note_version: number }
const toContact = (row: Row): SavedContact => ({ profileId: row.attendee_profile_id, note: row.note, noteVersion: row.note_version })

/** Supabase implementation: owner-only database functions (no table access). */
export function createSupabaseSavedContacts(client: TypedSupabaseClient): SavedContactsApi {
  // Known refusals become reasons; anything else (network, server) rejects.
  // Error details are never logged: they could carry note text.
  const refusal = (error: { hint?: string | null }): SavedWriteFailure => {
    const reason = error.hint ? HINTS[error.hint] : undefined
    if (!reason) throw new SavedContactsError()
    return reason
  }
  const one = (data: Row[] | null): SavedContact => {
    const row = data?.[0]
    if (!row) throw new SavedContactsError()
    return toContact(row)
  }
  return {
    async list(conferenceId) {
      const { data, error } = await client.rpc('list_saved_contacts', { p_conference_id: conferenceId })
      if (error) {
        const reason = refusal(error)
        if (reason === 'denied' || reason === 'closed') return { status: reason }
        throw new SavedContactsError()
      }
      return { status: 'ok', contacts: (data ?? []).map(toContact) }
    },
    async save(conferenceId, profileId) {
      const { data, error } = await client.rpc('save_contact', { p_conference_id: conferenceId, p_attendee_profile_id: profileId })
      return error ? { status: refusal(error) } : { status: 'ok', value: one(data) }
    },
    async remove(conferenceId, profileId, expectedNoteVersion) {
      const { data, error } = await client.rpc('remove_saved_contact', {
        p_conference_id: conferenceId,
        p_attendee_profile_id: profileId,
        ...(expectedNoteVersion === null ? {} : { p_expected_note_version: expectedNoteVersion }),
      })
      return error ? { status: refusal(error) } : { status: 'ok', value: data === true }
    },
    async setNote(conferenceId, profileId, note, expectedVersion) {
      const { data, error } = await client.rpc('set_saved_contact_note', {
        p_conference_id: conferenceId,
        p_attendee_profile_id: profileId,
        p_note: note,
        p_expected_version: expectedVersion,
      })
      return error ? { status: refusal(error) } : { status: 'ok', value: one(data) }
    },
  }
}

/**
 * Prototype implementation: fictional demo data held in memory (`entries`,
 * one map per demo sign-in) for the current demo session only (never written to browser storage). Applies the
 * same rules as the database: visible listings only, no self-save, note
 * length and versions.
 */
export function createMemorySavedContacts(
  entries: Map<string, SavedContact>,
  isVisible: (profileId: string) => boolean,
  ownProfileId: string | null,
): SavedContactsApi {
  const visible = () => [...entries.values()].filter((c) => isVisible(c.profileId))
  return {
    async list() {
      return { status: 'ok', contacts: visible().map((c) => ({ ...c })) }
    },
    async save(_conferenceId, profileId) {
      if (profileId === ownProfileId) return { status: 'invalid' }
      if (!isVisible(profileId)) return { status: 'unavailable' }
      const existing = entries.get(profileId) ?? { profileId, note: null, noteVersion: 0 }
      entries.set(profileId, existing)
      return { status: 'ok', value: { ...existing } }
    },
    async remove(_conferenceId, profileId, expectedNoteVersion) {
      const existing = entries.get(profileId)
      if (!existing) return { status: 'ok', value: false }
      if (expectedNoteVersion !== null && existing.noteVersion !== expectedNoteVersion) return { status: 'conflict' }
      entries.delete(profileId)
      return { status: 'ok', value: true }
    },
    async setNote(_conferenceId, profileId, note, expectedVersion) {
      const value = normalizeNote(note)
      if (value !== null && noteLength(value) > NOTE_MAX_LENGTH) return { status: 'invalid' }
      const existing = entries.get(profileId)
      if (!existing || !isVisible(profileId)) return { status: 'unavailable' }
      if (existing.noteVersion !== expectedVersion) return { status: 'conflict' }
      const next = { profileId, note: value, noteVersion: existing.noteVersion + 1 }
      entries.set(profileId, next)
      return { status: 'ok', value: { ...next } }
    },
  }
}
