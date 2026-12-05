import { ClipboardCheck, FileText, FolderOpen, Link2 } from 'lucide-react'
import type { Resource, ResourceKind, Sponsor } from '../../data/types'
import { initialsFor } from '../../lib/initials'
import { safeHttpUrl } from '../../lib/url'
import { ExternalLink } from '../ui/ExternalLink'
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
        <ExternalLink href={sponsor.websiteUrl} className="self-start">
          Visit website
        </ExternalLink>
      </div>
    </Card>
  )
}

const resourceKind: Record<ResourceKind, { label: string; action: string; icon: typeof FileText }> = {
  document: { label: 'Document', action: 'Open document', icon: FileText },
  link: { label: 'Link', action: 'Open link', icon: Link2 },
  evaluation: { label: 'Conference evaluation', action: 'Open evaluation', icon: ClipboardCheck },
  other: { label: 'Resource', action: 'Open resource', icon: FolderOpen },
}

/**
 * A published resource. Only an available resource with a valid http(s)
 * address gets a link; everything else is labeled as not yet available, so
 * no broken or internal (storage) link is ever rendered.
 */
export function ResourceCard({ resource, headingLevel = 3 }: { resource: Resource; headingLevel?: 2 | 3 }) {
  const Heading = headingLevel === 2 ? 'h2' : 'h3'
  const kind = resourceKind[resource.kind]
  const Icon = kind.icon
  const url = resource.status === 'available' ? safeHttpUrl(resource.url) : null
  return (
    <Card as="li" className="flex items-start gap-3">
      <Icon aria-hidden="true" size={22} className="mt-0.5 shrink-0 text-brand-secondary" />
      <div className="flex min-w-0 flex-1 flex-col gap-1.5">
        <Heading className="text-card-heading">{resource.title}</Heading>
        <div className="flex flex-wrap gap-2">
          <Badge tone="brand">{kind.label}</Badge>
          {url ? (
            <Badge tone="success">Available</Badge>
          ) : (
            <Badge tone="neutral">{resource.status === 'available' ? 'Not available online yet' : 'Coming soon'}</Badge>
          )}
        </div>
        {resource.description && <p className="text-secondary">{resource.description}</p>}
        {url && (
          <ExternalLink href={url} className="self-start">
            {kind.action}
            <span className="sr-only">: {resource.title}</span>
          </ExternalLink>
        )}
      </div>
    </Card>
  )
}
