import { ExternalLink, FileText, Link2 } from 'lucide-react'
import type { Resource, Sponsor } from '../../data/types'
import { initialsFor } from '../../lib/initials'
import { Badge } from '../ui/Badge'
import { Card } from '../ui/Card'

export function SponsorCard({ sponsor, headingLevel = 3 }: { sponsor: Sponsor; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  return (
    <Card as="li" className="flex items-start gap-4">
      {sponsor.logoUrl ? (
        <img src={sponsor.logoUrl} alt="" className="size-16 shrink-0 rounded-button object-contain" />
      ) : (
        <span
          aria-hidden="true"
          className="flex size-16 shrink-0 items-center justify-center rounded-button border border-dashed border-border-strong bg-bg text-section-heading text-text-secondary"
        >
          {initialsFor(sponsor.name)}
        </span>
      )}
      <div className="flex min-w-0 flex-col gap-1.5">
        <Heading className="text-card-heading">{sponsor.name}</Heading>
        <div className="flex flex-wrap gap-2">
          {sponsor.tier && <Badge tone="brand">{sponsor.tier}</Badge>}
          {sponsor.isPlaceholder && <Badge tone="warning">Example placeholder</Badge>}
        </div>
        {sponsor.description && <p className="text-secondary">{sponsor.description}</p>}
        {sponsor.websiteUrl && (
          <a href={sponsor.websiteUrl} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1 font-semibold text-brand underline underline-offset-4">
            Visit website <ExternalLink aria-hidden="true" size={14} />
            <span className="sr-only">(opens in a new tab)</span>
          </a>
        )}
      </div>
    </Card>
  )
}

export function ResourceCard({ resource, headingLevel = 3 }: { resource: Resource; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const Icon = resource.kind === 'file' ? FileText : Link2
  const available = resource.status === 'available' && resource.url
  return (
    <Card as="li" className="flex items-start gap-3">
      <Icon aria-hidden="true" size={22} className="mt-0.5 shrink-0 text-brand-secondary" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Heading className="text-card-heading">{resource.title}</Heading>
        {resource.description && <p className="text-secondary">{resource.description}</p>}
        {available ? (
          <a
            href={resource.url!}
            {...(resource.kind === 'file' ? { download: '' } : { target: '_blank', rel: 'noopener noreferrer' })}
            className="self-start font-semibold text-brand underline underline-offset-4"
          >
            {resource.kind === 'file' ? 'Download' : 'Open link'}
            <span className="sr-only">: {resource.title}</span>
          </a>
        ) : (
          <span>
            <Badge tone="neutral">Coming soon</Badge>
          </span>
        )}
      </div>
    </Card>
  )
}
