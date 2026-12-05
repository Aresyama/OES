import { CalendarDays, SearchX } from 'lucide-react'
import { useLocation, useSearchParams } from 'react-router'
import { RefreshControl } from '../../components/conference/ContentFreshness'
import { SessionCard } from '../../components/conference/SessionCard'
import { Button } from '../../components/ui/Button'
import { PageHeader } from '../../components/ui/Headers'
import { SearchInput } from '../../components/ui/SearchInput'
import { Select } from '../../components/ui/Select'
import { EmptyState } from '../../components/ui/States'
import { Tabs } from '../../components/ui/Tabs'
import { useConference } from '../../conference/context'
import { pageCopy } from '../../content/pageCopy'
import {
  conferenceTimeState,
  filterSessions,
  groupByStartTime,
  sessionsForDay,
  sessionTypeOptions,
} from '../../data/selectors'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatCalendarDate, formatTime } from '../../lib/time'
import { useClock, useConferenceData } from '../../state/contexts'

export function SchedulePage() {
  const conference = useConference()
  const index = useConferenceData()
  const { now } = useClock()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const copy = pageCopy.schedule
  useDocumentTitle(copy.title, conference.shortName)

  const tz = conference.timeZone
  const days = index.days

  if (days.length === 0 || index.content.sessions.length === 0) {
    return (
      <div className="flex flex-col gap-6">
        <PageHeader title={copy.title} description={copy.description} />
        <RefreshControl />
        <EmptyState icon={<CalendarDays size={24} />} title={copy.emptyTitle} description={copy.emptyDescription} />
      </div>
    )
  }

  const { currentDay } = conferenceTimeState(days, tz, now)
  const dayId = days.some((d) => d.id === params.get('day')) ? params.get('day')! : (currentDay?.id ?? days[0].id)
  const query = params.get('q') ?? ''
  const trackId = index.tracksById.has(params.get('track') ?? '') ? params.get('track') : null
  const typeParam = params.get('type')
  const typeOptions = sessionTypeOptions(index)
  const typeId = typeOptions.some((o) => o.value === typeParam) ? typeParam : null
  const hasFilters = Boolean(query || trackId || typeId)

  function update(changes: Record<string, string | null>) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) {
      if (value) next.set(key, value)
      else next.delete(key)
    }
    setParams(next, { replace: true, preventScrollReset: true })
  }

  const linkState = { from: `${location.pathname}${location.search}` }

  function renderDay(id: string) {
    const day = index.daysById.get(id)!
    const daySessions = sessionsForDay(index, id)
    const results = filterSessions(index, daySessions, { query, trackId, typeId })
    const groups = groupByStartTime(results)
    const dayNumber = days.findIndex((d) => d.id === id) + 1

    return (
      <section aria-labelledby={`day-heading-${id}`} className="flex flex-col gap-5">
        <div className="flex flex-col gap-0.5">
          <h2 id={`day-heading-${id}`} className="text-section-heading">
            Day {dayNumber}: {formatCalendarDate(day.date, 'medium')}
          </h2>
          {day.title && <p className="text-secondary">{day.title}</p>}
        </div>
        <p role="status" className="text-meta">
          {results.length === daySessions.length
            ? `${results.length} ${results.length === 1 ? 'session' : 'sessions'}`
            : `${results.length} of ${daySessions.length} sessions match your filters`}
        </p>

        {groups.length === 0 ? (
          <EmptyState
            headingLevel={3}
            icon={<SearchX size={24} />}
            title="No sessions match your filters"
            description="Try a different search term, choose another day or clear the filters."
            action={
              <Button variant="secondary" onClick={() => update({ q: null, track: null, type: null })}>
                Clear filters
              </Button>
            }
          />
        ) : (
          <ol className="flex flex-col gap-6">
            {groups.map((group) => {
              const concurrent = group.sessions.length > 1
              const headingId = `t-${id}-${Date.parse(group.startsAt)}`
              return (
                <li key={group.startsAt} aria-labelledby={headingId} className="flex flex-col gap-3">
                  <h3 id={headingId} className="flex flex-wrap items-baseline gap-x-2 text-card-heading text-brand">
                    <time dateTime={group.startsAt}>{formatTime(group.startsAt, tz)}</time>
                    {concurrent && (
                      <span className="text-meta">{group.sessions.length} concurrent sessions</span>
                    )}
                  </h3>
                  <ul
                    className={
                      concurrent
                        ? 'flex flex-col gap-3 border-l-4 border-brand-subtle pl-3 md:pl-4'
                        : 'flex flex-col gap-3'
                    }
                  >
                    {group.sessions.map((session) => (
                      <li key={session.id}>
                        <SessionCard session={session} conferenceSlug={conference.slug} timeZone={tz} linkState={linkState} />
                      </li>
                    ))}
                  </ul>
                </li>
              )
            })}
          </ol>
        )}
      </section>
    )
  }

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={copy.title} description={copy.description} />
      <RefreshControl />

      <div role="search" aria-label="Filter sessions" className="grid gap-3 rounded-card border border-border bg-surface p-4 md:grid-cols-2">
        <div className="md:col-span-2">
          <SearchInput
            label="Search sessions"
            hideLabel={false}
            placeholder="Title, description, speaker or location"
            value={query}
            onChange={(event) => update({ q: event.target.value || null })}
          />
        </div>
        <Select
          label="Track"
          placeholder="All tracks"
          value={trackId ?? ''}
          options={index.content.tracks.map((t) => ({ value: t.id, label: t.name }))}
          onChange={(event) => update({ track: event.target.value || null })}
        />
        <Select
          label="Session type"
          placeholder="All session types"
          value={typeId ?? ''}
          options={typeOptions}
          onChange={(event) => update({ type: event.target.value || null })}
        />
        <div className="md:col-span-2">
          <Button variant="ghost" size="sm" disabled={!hasFilters} onClick={() => update({ q: null, track: null, type: null })}>
            Clear filters
          </Button>
        </div>
      </div>

      <Tabs
        label="Conference days"
        selectedId={dayId}
        onSelect={(id) => update({ day: id })}
        items={days.map((day, i) => ({
          id: day.id,
          label: (
            <span className="flex flex-col items-center leading-tight">
              <span>Day {i + 1}</span>
              <span className="sr-only">, </span>
              <span className="text-small font-normal">{formatCalendarDate(day.date, 'short')}</span>
            </span>
          ),
          content: day.id === dayId ? renderDay(day.id) : null,
        }))}
      />
    </div>
  )
}
