import { Clock3 } from 'lucide-react'
import { PageHeader } from '../../components/ui/Headers'
import { EmptyState } from '../../components/ui/States'
import { useConference } from '../../conference/context'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

const features = {
  agenda: { title: 'My Agenda', description: 'Personal agendas' },
  attendees: { title: 'Attendees', description: 'The attendee directory' },
  profile: { title: 'My Profile', description: 'Attendee profiles' },
} as const

/**
 * Live mode: personal features are connected to the database in later phases
 * (agenda 007, directory and profiles 008). Never shows simulated data.
 */
export function FeatureUnavailablePage({ feature }: { feature: keyof typeof features }) {
  const conference = useConference()
  const { title, description } = features[feature]
  useDocumentTitle(title, conference.shortName)
  return (
    <div className="flex flex-col gap-6">
      <PageHeader title={title} />
      <EmptyState
        icon={<Clock3 size={24} />}
        title="Not available yet"
        description={`${description} will be available in a future update of this site.`}
      />
    </div>
  )
}
