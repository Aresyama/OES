import { Mail } from 'lucide-react'
import { attendeeDisplayName } from '../../data/selectors'
import type { AttendeeProfile } from '../../data/types'
import { isEmailAddress } from '../../profile/profileFields'
import { Avatar } from '../ui/Avatar'
import { Badge } from '../ui/Badge'
import { ExternalLink } from '../ui/ExternalLink'

interface AttendeeProfileViewProps {
  profile: AttendeeProfile
  headingLevel?: 1 | 2 | 3
}

/** What other attendees see. The contact email appears only with its own consent. Initials only, never photos. */
export function AttendeeProfileView({ profile, headingLevel = 1 }: AttendeeProfileViewProps) {
  const Heading = headingLevel === 1 ? 'h1' : headingLevel === 2 ? 'h2' : 'h3'
  const name = attendeeDisplayName(profile)
  const email = profile.showPublicEmail && profile.publicEmail && isEmailAddress(profile.publicEmail) ? profile.publicEmail : null

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <Avatar name={name} size="lg" decorative />
        <div className="flex min-w-0 flex-col gap-0.5">
          <Heading className={headingLevel === 1 ? 'text-page-title break-words' : 'text-section-heading break-words'}>{name}</Heading>
          {profile.title && <p className="text-body break-words">{profile.title}</p>}
          {profile.organization && <p className="text-secondary break-words">{profile.organization}</p>}
        </div>
      </div>
      {profile.bio && <p className="text-body whitespace-pre-line break-words">{profile.bio}</p>}
      {profile.interests.length > 0 && (
        <div className="flex flex-col gap-2">
          <p className="text-label">Professional interests</p>
          <ul className="flex flex-wrap gap-1.5">
            {profile.interests.map((i) => (
              <li key={i}>
                <Badge tone="brand">{i}</Badge>
              </li>
            ))}
          </ul>
        </div>
      )}
      {(profile.websiteUrl || profile.linkedinUrl || email) && (
      <ul className="flex flex-col gap-1">
        {profile.websiteUrl && (
          <li>
            <ExternalLink href={profile.websiteUrl}>Website</ExternalLink>
          </li>
        )}
        {profile.linkedinUrl && (
          <li>
            <ExternalLink href={profile.linkedinUrl}>LinkedIn</ExternalLink>
          </li>
        )}
        {email && (
          <li>
            <a
              href={`mailto:${email}`}
              className="inline-flex min-h-11 items-center gap-1.5 font-semibold break-all text-brand underline underline-offset-4"
            >
              <Mail aria-hidden="true" size={16} className="shrink-0" /> {email}
            </a>
          </li>
        )}
      </ul>
      )}
    </div>
  )
}
