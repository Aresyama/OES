import {
  CircleHelp,
  FolderOpen,
  Handshake,
  Info,
  Map as MapIcon,
  Megaphone,
  Mic,
  UserRound,
  type LucideIcon,
} from 'lucide-react'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { PageHeader, SectionHeader } from '../../components/ui/Headers'
import { useConference } from '../../conference/context'
import { pageCopy } from '../../content/pageCopy'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

interface MoreEntry {
  label: string
  icon: LucideIcon
}

const groups: ReadonlyArray<{ id: string; title: string; entries: readonly MoreEntry[] }> = [
  {
    id: 'conference',
    title: 'Conference',
    entries: [
      { label: 'Speakers', icon: Mic },
      { label: 'Venues and maps', icon: MapIcon },
      { label: 'Announcements', icon: Megaphone },
      { label: 'Conference information', icon: Info },
      { label: 'Sponsors and partners', icon: Handshake },
      { label: 'Resources', icon: FolderOpen },
    ],
  },
  {
    id: 'account',
    title: 'Account and support',
    entries: [
      { label: 'My profile', icon: UserRound },
      { label: 'Help', icon: CircleHelp },
    ],
  },
]

export function MorePage() {
  const conference = useConference()
  const copy = pageCopy.more
  useDocumentTitle(copy.title, conference.shortName)

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={copy.title} description={copy.description} />
      <p className="text-secondary">{copy.notice}</p>
      {groups.map((group) => (
        <section key={group.id} aria-labelledby={`more-${group.id}`} className="flex flex-col gap-3">
          <SectionHeader id={`more-${group.id}`} title={group.title} />
          <Card padding="none">
            <ul className="divide-y divide-border">
              {group.entries.map(({ label, icon: Icon }) => (
                <li key={label} className="flex min-h-14 items-center gap-3 px-4 py-2">
                  <Icon aria-hidden="true" size={20} className="shrink-0 text-text-secondary" />
                  <span className="min-w-0 flex-1 text-body text-text-secondary">{label}</span>
                  <Badge tone="neutral">Coming soon</Badge>
                </li>
              ))}
            </ul>
          </Card>
        </section>
      ))}
    </div>
  )
}
