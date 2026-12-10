import { useConference } from '../conference/context'
import { formatDateTimeLabel } from '../lib/time'

/** "December 9, 2026 at 4:13 PM PST" in the conference time zone. */
export function useSavedAtLabel(savedAt: Date | null): string | null {
  const { timeZone } = useConference()
  return savedAt ? formatDateTimeLabel(savedAt, timeZone) : null
}
