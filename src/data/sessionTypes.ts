import type { SessionType, SessionTypeId } from './types'

export const sessionTypes: readonly SessionType[] = [
  { id: 'keynote', label: 'Keynote' },
  { id: 'panel', label: 'Panel Discussion' },
  { id: 'presentation', label: 'Presentation' },
  { id: 'workshop', label: 'Workshop' },
  { id: 'networking', label: 'Networking' },
  { id: 'meal', label: 'Meal' },
  { id: 'field-experience', label: 'Field Experience' },
  { id: 'registration', label: 'Registration' },
  { id: 'break', label: 'Break' },
  { id: 'closing', label: 'Closing Session' },
]

const labels = new Map(sessionTypes.map((type) => [type.id, type.label]))

export function sessionTypeLabel(id: SessionTypeId): string {
  return labels.get(id) ?? id
}
