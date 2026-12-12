import { Mic } from 'lucide-react'
import type { ReactNode } from 'react'
import { Link } from 'react-router'
import { useConference } from '../../conference/context'
import { entityPath } from '../../conference/paths'
import { attendeeDisplayName } from '../../data/selectors'
import type { AttendeeProfile } from '../../data/types'
import { useConferenceData } from '../../state/contexts'
import { Avatar } from '../ui/Avatar'
import { Badge } from '../ui/Badge'
import { SaveFailureMessage, SaveStarButton } from './SaveStarButton'

/**
 * Directory card: the profile link and the save star are separate, adjacent
 * controls, so saving never opens the profile.
 */
export function AttendeeCard({ profile, isOwn, children }: { profile: AttendeeProfile; isOwn: boolean; children?: ReactNode }) {
  const conference = useConference()
  const index = useConferenceData()
  const name = attendeeDisplayName(profile)
  return (
    <div className="flex h-full flex-col rounded-card border border-border bg-surface shadow-card">
      <div className="flex items-start">
        <Link
          to={entityPath.attendee(conference.slug, profile.id)}
          className="flex min-w-0 flex-1 items-start gap-3 rounded-card p-4 hover:bg-hover"
        >
          <Avatar name={name} decorative />
          <span className="flex min-w-0 flex-col gap-1">
            <span className="text-card-heading break-words">
              {name}
              {isOwn && <span className="text-meta"> (you)</span>}
            </span>
            {profile.speakerId && index.speakersById.has(profile.speakerId) && (
              <span>
                <Badge tone="info" icon={<Mic aria-hidden="true" size={14} />}>
                  Speaker
                </Badge>
              </span>
            )}
            {(profile.title || profile.organization) && (
              <span className="text-meta break-words">{[profile.title, profile.organization].filter(Boolean).join(', ')}</span>
            )}
            {profile.interests.length > 0 && (
              <span className="flex flex-wrap gap-1.5 pt-1">
                {profile.interests.map((i) => (
                  <Badge key={i} tone="brand">
                    {i}
                  </Badge>
                ))}
              </span>
            )}
          </span>
        </Link>
        <div className="shrink-0 p-2">
          <SaveStarButton profile={profile} />
        </div>
      </div>
      <div className="px-4 empty:hidden">
        <SaveFailureMessage profileId={profile.id} />
      </div>
      {children}
    </div>
  )
}
