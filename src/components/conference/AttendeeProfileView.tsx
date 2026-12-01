import { ExternalLink, Mail } from 'lucide-react'
import { attendeeDisplayName } from '../../data/selectors'
import type { AttendeeProfile } from '../../data/types'
import { Avatar } from '../ui/Avatar'
import { Badge } from '../ui/Badge'

interface AttendeeProfileViewProps {
  profile: AttendeeProfile
  headingLevel?: 1 | 2 | 3
}

/** What other attendees see. Public email appears only with its own opt-in. */
export function AttendeeProfileView({ profile, headingLevel = 1 }: AttendeeProfileViewProps) {
  const Heading = headingLevel === 1 ? 'h1' : headingLevel === 2 ? 'h2' : 'h3'
  const name = attendeeDisplayName(profile)
  const links = [
    profile.websiteUrl && { href: profile.websiteUrl, label: 'Website' },
    profile.linkedinUrl && { href: profile.linkedinUrl, label: 'LinkedIn' },
  ].filter((l): l is { href: string; label: string } => Boolean(l))

  return (
    <div className="flex flex-col gap-4">
      <div className="flex items-center gap-4">
        <Avatar name={name} size="lg" decorative />
        <div className="flex min-w-0 flex-col gap-0.5">
          <Heading className={headingLevel === 1 ? 'text-page-title' : 'text-section-heading'}>{name}</Heading>
          {profile.title && <p className="text-body">{profile.title}</p>}
          {profile.organization && <p className="text-secondary">{profile.organization}</p>}
        </div>
      </div>
      {profile.bio && <p className="text-body">{profile.bio}</p>}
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
      {(links.length > 0 || (profile.showPublicEmail && profile.publicEmail)) && (
        <ul className="flex flex-col gap-2">
          {links.map((l) => (
            <li key={l.label}>
              <a href={l.href} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand underline underline-offset-4">
                {l.label} <ExternalLink aria-hidden="true" size={14} />
                <span className="sr-only">(opens in a new tab)</span>
              </a>
            </li>
          ))}
          {profile.showPublicEmail && profile.publicEmail && (
            <li>
              <a href={`mailto:${profile.publicEmail}`} className="inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand underline underline-offset-4">
                <Mail aria-hidden="true" size={16} /> {profile.publicEmail}
              </a>
            </li>
          )}
        </ul>
      )}
    </div>
  )
}
