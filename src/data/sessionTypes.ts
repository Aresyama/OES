import type { SessionType } from './types'

/**
 * Session types used by the fictional prototype dataset only. Live
 * conferences configure their own types in the database; the interface reads
 * labels from ConferenceContent.sessionTypes and never from this list.
 */
export type PrototypeSessionTypeId =
  | 'keynote'
  | 'panel'
  | 'presentation'
  | 'workshop'
  | 'networking'
  | 'meal'
  | 'field-experience'
  | 'registration'
  | 'break'
  | 'closing'

export const prototypeSessionTypes: ReadonlyArray<SessionType & { id: PrototypeSessionTypeId }> = [
  { id: 'keynote', label: 'Keynote', order: 1 },
  { id: 'panel', label: 'Panel Discussion', order: 2 },
  { id: 'presentation', label: 'Presentation', order: 3 },
  { id: 'workshop', label: 'Workshop', order: 4 },
  { id: 'networking', label: 'Networking', order: 5 },
  { id: 'meal', label: 'Meal', order: 6 },
  { id: 'field-experience', label: 'Field Experience', order: 7 },
  { id: 'registration', label: 'Registration', order: 8 },
  { id: 'break', label: 'Break', order: 9 },
  { id: 'closing', label: 'Closing Session', order: 10 },
]
