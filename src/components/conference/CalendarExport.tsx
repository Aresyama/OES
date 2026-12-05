import { CalendarPlus } from 'lucide-react'
import { useConference } from '../../conference/context'
import { isCanceled, sessionLocationLabel } from '../../data/selectors'
import type { Session } from '../../data/types'
import { buildCalendar, downloadCalendar, eventUid } from '../../lib/ics'
import { useAnnounce, useConferenceData } from '../../state/contexts'
import { Button } from '../ui/Button'

export const CALENDAR_EXPORT_NOTE =
  'Calendar exports reflect the schedule at the time of download. Check the conference app for updates.'

interface CalendarExportProps {
  sessions: readonly Session[]
  filename: string
  label: string
  calendarName: string
}

export function CalendarExport({ sessions, filename, label, calendarName }: CalendarExportProps) {
  const conference = useConference()
  const index = useConferenceData()
  const announce = useAnnounce()

  // Canceled sessions are never exported; rescheduled ones use their current time and location.
  const exportable = sessions.filter((s) => !isCanceled(s))

  function exportCalendar() {
    const sampleNote = index.content.isSample ? '\n\nSample conference content (prototype).' : ''
    const ics = buildCalendar(
      exportable.map((session) => ({
        uid: eventUid(conference.slug, session.id),
        title: session.title,
        startsAt: session.startsAt,
        endsAt: session.endsAt,
        description: (session.description ?? '') + sampleNote,
        location: sessionLocationLabel(index, session),
      })),
      { name: calendarName },
    )
    const ok = downloadCalendar(filename, ics)
    announce(ok ? `Calendar file ${filename} downloaded.` : 'Calendar download is not supported in this browser.')
  }

  return (
    <div className="flex flex-col gap-2">
      <div>
        <Button
          variant="secondary"
          icon={<CalendarPlus aria-hidden="true" size={18} />}
          onClick={exportCalendar}
          disabled={exportable.length === 0}
        >
          {label}
        </Button>
      </div>
      <p className="text-meta">{CALENDAR_EXPORT_NOTE}</p>
    </div>
  )
}
