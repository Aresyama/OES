import { CircleHelp, FolderOpen, Handshake, Info, Map as MapIcon, Megaphone, Mic, UserRound } from 'lucide-react'
import { ListLinkRow } from '../../components/conference/ListLinkRow'
import { Badge } from '../../components/ui/Badge'
import { Card } from '../../components/ui/Card'
import { PageHeader, SectionHeader } from '../../components/ui/Headers'
import { useConference } from '../../conference/context'
import { conferencePath, type ConferenceSection } from '../../conference/paths'
import { pageCopy } from '../../content/pageCopy'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'
import { profilesConnected } from '../../config/features'
import { useDemoAuth, useOwnProfile } from '../../state/contexts'

const conferenceEntries: ReadonlyArray<{ label: string; section: ConferenceSection; icon: typeof Mic }> = [
  { label: 'Speakers', section: 'speakers', icon: Mic },
  { label: 'Venues and maps', section: 'venues', icon: MapIcon },
  { label: 'Announcements', section: 'announcements', icon: Megaphone },
  { label: 'Conference information', section: 'info', icon: Info },
  { label: 'Sponsors and partners', section: 'sponsors', icon: Handshake },
  { label: 'Resources', section: 'resources', icon: FolderOpen },
]

export function MorePage() {
  const conference = useConference()
  const { user, enabled } = useDemoAuth()
  const own = useOwnProfile()
  const prototype = own.storage === 'device'
  const copy = pageCopy.more
  useDocumentTitle(copy.title, conference.shortName)
  const slug = conference.slug

  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={copy.title} description={copy.description} />
      <section aria-labelledby="more-conference" className="flex flex-col gap-3">
        <SectionHeader id="more-conference" title="Conference" />
        <Card padding="none">
          <ul className="divide-y divide-border">
            {conferenceEntries.map((e) => (
              <li key={e.section}>
                <ListLinkRow to={conferencePath(slug, e.section)} label={e.label} icon={e.icon} />
              </li>
            ))}
          </ul>
        </Card>
      </section>
      <section aria-labelledby="more-account" className="flex flex-col gap-3">
        <SectionHeader id="more-account" title="Account and support" />
        <Card padding="none">
          <ul className="divide-y divide-border">
            <li>
              <ListLinkRow
                to={conferencePath(slug, 'profile')}
                label="My profile"
                icon={UserRound}
                description={
                  !profilesConnected
                    ? 'Not available yet'
                    : !prototype
                      ? own.status === 'guest'
                        ? 'Sign in to manage your profile'
                        : 'Professional profile and directory settings'
                      : user
                        ? `${user.displayName} (demo account)`
                        : enabled
                          ? 'Demo sign-in required'
                          : 'Sign-in not available yet'
                }
                trailing={profilesConnected && own.status === 'guest' ? <Badge tone="neutral">Guest</Badge> : undefined}
              />
            </li>
            <li>
              <ListLinkRow to={conferencePath(slug, 'help')} label="Help" icon={CircleHelp} description={prototype ? 'About this prototype' : 'Signing in and getting help'} />
            </li>
          </ul>
        </Card>
      </section>
    </div>
  )
}
