import { Eye } from 'lucide-react'
import type { ReactNode } from 'react'
import type { AnnouncementRow, InformationRow, ProgramData, SessionRow } from '../../admin/api'
import { ErrorAlert, LoadGate, PageIntro, PublicationBadge } from '../../admin/components/common'
import { useAdminConference, useAdminLoad, useAdminSession } from '../../admin/context'
import { locationLabel, sessionWhen, speakerName } from '../../admin/schedule'
import { Badge } from '../../components/ui/Badge'
import { ButtonLink } from '../../components/ui/Button'
import { EmptyState } from '../../components/ui/States'
import { conferencePath } from '../../conference/paths'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { formatDateTime } from '../../lib/time'

const priorityLabels: Record<string, string> = { information: 'Information', update: 'Update', urgent: 'Urgent' }

interface PreviewData {
  program: ProgramData
  announcements: AnnouncementRow[]
  information: InformationRow[]
}

/**
 * Read-only preview of everything in the conference, drafts included, for its
 * administrators. Rows come from the admin API (RLS: assigned admin with MFA),
 * never from the attendee content source, and nothing here can change agendas
 * or reach the directory.
 */
export function DraftPreviewPage() {
  const { api } = useAdminSession()
  const { conference } = useAdminConference()
  useDocumentTitle('Draft preview', `${conference.short_name} administration`)
  const state = useAdminLoad<PreviewData>(async () => {
    const [program, announcements, information] = await Promise.all([
      api.loadProgram(conference.id),
      api.listRows<AnnouncementRow>('announcements', conference.id, 'created_at'),
      api.listRows<InformationRow>('information_items', conference.id, 'display_order'),
    ])
    return { program, announcements, information }
  }, [api, conference.id])
  const tz = conference.time_zone

  return (
    <>
      <PageIntro
        title="Draft preview"
        description="Everything in this conference, including drafts. Only published items appear in the attendee app."
        action={
          <ButtonLink to={conferencePath(conference.slug)} target="_blank" rel="noreferrer" variant="secondary">
            Open attendee app <span className="sr-only">(new tab, published content only)</span>
          </ButtonLink>
        }
      />
      <p className="sticky top-0 z-10 flex items-center gap-2 rounded-card border border-warning-border bg-warning-bg px-3 py-2 text-body font-semibold">
        <Eye aria-hidden="true" size={18} /> Draft preview: not visible to attendees
      </p>
      {conference.status !== 'published' && (
        <ErrorAlert error="The conference itself is not published, so attendees cannot see any of its content yet." />
      )}
      <LoadGate state={state} label="preview">
        {({ program, announcements, information }) => (
          <div className="flex flex-col gap-6">
            <PreviewSection title="Schedule" count={program.sessions.length}>
              {program.days.map((day) => {
                const sessions = program.sessions.filter((s) => s.day_id === day.id)
                return (
                  <div key={day.id} className="flex flex-col gap-2">
                    <h3 className="flex flex-wrap items-center gap-2 text-card-heading">
                      Day {day.day_number} ({day.date}) <PublicationBadge status={day.status} />
                    </h3>
                    {sessions.length === 0 ? (
                      <p className="text-meta">No sessions on this day.</p>
                    ) : (
                      <ul className="flex flex-col gap-2">
                        {sessions.map((s) => (
                          <SessionPreview key={s.id} session={s} program={program} timeZone={tz} />
                        ))}
                      </ul>
                    )}
                  </div>
                )
              })}
            </PreviewSection>

            <PreviewSection title="Speakers" count={program.speakers.length}>
              <ul className="grid gap-2 md:grid-cols-2">
                {program.speakers.map((s) => (
                  <PreviewItem key={s.id} title={speakerName(s)} status={s.status}>
                    {[s.professional_title, s.organization].filter(Boolean).join(', ') && (
                      <p className="text-meta">{[s.professional_title, s.organization].filter(Boolean).join(', ')}</p>
                    )}
                    {s.biography && <p className="text-body whitespace-pre-line">{s.biography}</p>}
                  </PreviewItem>
                ))}
              </ul>
            </PreviewSection>

            <PreviewSection title="Locations" count={program.venues.length}>
              <ul className="grid gap-2 md:grid-cols-2">
                {program.venues.map((v) => (
                  <PreviewItem key={v.id} title={v.name} status={v.status}>
                    {v.description && <p className="text-body">{v.description}</p>}
                    {[v.address, v.city, v.region].filter(Boolean).length > 0 && (
                      <p className="text-meta">{[v.address, v.city, v.region].filter(Boolean).join(', ')}</p>
                    )}
                    {v.accessibility_notes && <p className="text-body">Accessibility: {v.accessibility_notes}</p>}
                    <ul className="flex flex-col gap-1">
                      {program.rooms
                        .filter((r) => r.venue_id === v.id)
                        .map((r) => (
                          <li key={r.id} className="flex flex-wrap items-center gap-2 text-meta">
                            Room: {r.name} <PublicationBadge status={r.status} />
                          </li>
                        ))}
                    </ul>
                  </PreviewItem>
                ))}
              </ul>
            </PreviewSection>

            <PreviewSection title="Announcements" count={announcements.length}>
              <ul className="flex flex-col gap-2">
                {announcements.map((a) => (
                  <PreviewItem key={a.id} title={a.title} status={a.status} extra={<Badge tone={a.priority === 'urgent' ? 'error' : 'neutral'}>{priorityLabels[a.priority] ?? a.priority}</Badge>}>
                    <p className="text-body whitespace-pre-line">{a.message}</p>
                    <p className="text-meta">
                      {a.published_at ? `Publication: ${formatDateTime(a.published_at, tz)}` : 'No publication time'}
                      {a.expires_at ? ` · Expires: ${formatDateTime(a.expires_at, tz)}` : ''}
                    </p>
                  </PreviewItem>
                ))}
              </ul>
            </PreviewSection>

            <PreviewSection title="Conference information" count={information.length}>
              <ul className="flex flex-col gap-2">
                {information.map((i) => (
                  <PreviewItem key={i.id} title={i.title} status={i.status} extra={i.is_pending ? <Badge tone="neutral">To be announced</Badge> : null}>
                    <p className="text-meta">{i.category}</p>
                    <p className="text-body whitespace-pre-line">{i.content}</p>
                  </PreviewItem>
                ))}
              </ul>
            </PreviewSection>
          </div>
        )}
      </LoadGate>
    </>
  )
}

function PreviewSection({ title, count, children }: { title: string; count: number; children: ReactNode }) {
  const id = `preview-${title.toLowerCase().replace(/\s+/g, '-')}`
  return (
    <section aria-labelledby={id} className="flex flex-col gap-3">
      <h2 id={id} className="text-section-heading">
        {title}
      </h2>
      {count === 0 ? <EmptyState title={`No ${title.toLowerCase()} yet`} /> : children}
    </section>
  )
}

function PreviewItem({ title, status, extra, children }: { title: string; status: string; extra?: ReactNode; children?: ReactNode }) {
  return (
    <li className="flex flex-col gap-2 rounded-card border border-border bg-surface p-3">
      <div className="flex flex-wrap items-center gap-2">
        <p className="text-card-heading break-words">{title}</p>
        <PublicationBadge status={status} />
        {extra}
      </div>
      {children}
    </li>
  )
}

function SessionPreview({ session, program, timeZone }: { session: SessionRow; program: ProgramData; timeZone: string }) {
  const where = locationLabel(session.room_id, program.rooms, program.venues)
  const type = program.types.find((t) => t.id === session.type_id)?.name
  const track = program.tracks.find((t) => t.id === session.track_id)?.name
  const speakers = program.links
    .filter((l) => l.session_id === session.id)
    .map((l) => program.speakers.find((s) => s.id === l.speaker_id))
    .filter((s) => s !== undefined)
  return (
    <PreviewItem
      title={session.title}
      status={session.status}
      extra={session.schedule_status !== 'scheduled' ? <Badge tone={session.schedule_status === 'canceled' ? 'error' : 'warning'}>{session.schedule_status === 'canceled' ? 'Canceled' : 'Rescheduled'}</Badge> : null}
    >
      <p className="text-meta">
        {sessionWhen(session, timeZone)} · {where ?? 'No room'}
        {type ? ` · ${type}` : ''}
        {track ? ` · ${track}` : ''}
      </p>
      {speakers.length > 0 && <p className="text-meta">With {speakers.map(speakerName).join(', ')}</p>}
      {session.notice && <p className="text-body font-semibold">{session.notice}</p>}
      {(session.description ?? session.short_description) && <p className="text-body whitespace-pre-line">{session.description ?? session.short_description}</p>}
    </PreviewItem>
  )
}
