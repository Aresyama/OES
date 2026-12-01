import { Bookmark, CalendarDays, Ellipsis, House, Plus, Share2, Trash2, Users } from 'lucide-react'
import { useState, type ReactNode } from 'react'
import { MemoryRouter } from 'react-router'
import { BottomNavigation } from '../../components/layout/BottomNavigation'
import { Alert } from '../../components/ui/Alert'
import { Avatar } from '../../components/ui/Avatar'
import { Badge } from '../../components/ui/Badge'
import { Button } from '../../components/ui/Button'
import { Card } from '../../components/ui/Card'
import { Dialog } from '../../components/ui/Dialog'
import { PageHeader, SectionHeader } from '../../components/ui/Headers'
import { IconButton } from '../../components/ui/IconButton'
import { SearchInput } from '../../components/ui/SearchInput'
import { Select } from '../../components/ui/Select'
import { EmptyState, ErrorState, LoadingState, Skeleton } from '../../components/ui/States'
import { Tabs } from '../../components/ui/Tabs'
import { TextInput } from '../../components/ui/TextInput'
import { attendeeNavItems } from '../../config/navigation'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

/**
 * Development-only design system preview, mounted by main.tsx at /dev/design
 * when import.meta.env.DEV is true. Excluded from production builds.
 */

const swatches: ReadonlyArray<{ token: string; label: string; textOn?: string }> = [
  { token: '--brand-primary', label: 'Brand primary', textOn: '--color-on-primary' },
  { token: '--brand-secondary', label: 'Brand secondary', textOn: '--color-on-primary' },
  { token: '--brand-accent', label: 'Brand accent (decorative)', textOn: '--color-on-accent' },
  { token: '--brand-subtle', label: 'Brand subtle' },
  { token: '--color-bg', label: 'Background' },
  { token: '--color-surface', label: 'Surface' },
  { token: '--color-text', label: 'Text primary', textOn: '--color-surface' },
  { token: '--color-text-secondary', label: 'Text secondary', textOn: '--color-surface' },
  { token: '--color-border', label: 'Border' },
  { token: '--color-border-strong', label: 'Border strong (controls)', textOn: 'none' },
  { token: '--color-focus', label: 'Focus', textOn: '--color-surface' },
  { token: '--color-selected', label: 'Selected' },
  { token: '--color-hover', label: 'Hover' },
  { token: '--color-disabled-bg', label: 'Disabled' },
  { token: '--color-success', label: 'Success', textOn: '--color-surface' },
  { token: '--color-warning', label: 'Warning', textOn: '--color-surface' },
  { token: '--color-error', label: 'Error', textOn: '--color-surface' },
  { token: '--color-info', label: 'Information', textOn: '--color-surface' },
]

function Section({ id, title, children }: { id: string; title: string; children: ReactNode }) {
  return (
    <section aria-labelledby={id} className="flex flex-col gap-4 border-t border-border pt-8">
      <SectionHeader id={id} title={title} />
      {children}
    </section>
  )
}

function DesignPreviewPage() {
  useDocumentTitle('Design system preview')
  const [dialogOpen, setDialogOpen] = useState(false)

  return (
    <div className="min-h-dvh bg-bg text-text">
      <main className="mx-auto flex max-w-5xl flex-col gap-8 px-[var(--space-page-x)] py-10">
        <PageHeader
          eyebrow={<span><Badge tone="info">Development only</Badge></span>}
          title="Design system preview"
          description="Tokens and components. This route is excluded from production builds."
        />

        <Section id="colors" title="Colors">
          <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
            {swatches.map((swatch) => (
              <li key={swatch.token} className="flex flex-col gap-1.5">
                <div
                  className="flex h-16 items-end rounded-button border border-border p-2 text-small font-semibold"
                  style={{
                    background: `var(${swatch.token})`,
                    color: swatch.textOn && swatch.textOn !== 'none' ? `var(${swatch.textOn})` : 'var(--color-text)',
                  }}
                >
                  {swatch.textOn !== 'none' && 'Aa'}
                </div>
                <span className="text-label">{swatch.label}</span>
                <code className="text-small text-text-secondary">{swatch.token}</code>
              </li>
            ))}
          </ul>
        </Section>

        <Section id="type" title="Typography">
          <div className="flex flex-col gap-3">
            <p className="text-page-title">Page title</p>
            <p className="text-section-heading">Section heading</p>
            <p className="text-card-heading">Card heading</p>
            <p className="text-body">Body text for descriptions and general reading content.</p>
            <p className="text-secondary">Secondary text for supporting information.</p>
            <p className="text-label">Label</p>
            <p className="text-meta">Metadata · 9:00 AM to 10:30 AM · Room 101</p>
            <p className="text-small">Small supporting text</p>
          </div>
        </Section>

        <Section id="buttons" title="Buttons">
          <div className="flex flex-wrap items-center gap-3">
            <Button>Primary</Button>
            <Button variant="secondary">Secondary</Button>
            <Button variant="ghost">Ghost</Button>
            <Button variant="danger" icon={<Trash2 aria-hidden="true" size={18} />}>
              Danger
            </Button>
            <Button icon={<Plus aria-hidden="true" size={18} />} size="sm">
              Small
            </Button>
            <Button loading>Saving</Button>
            <Button disabled>Disabled</Button>
            <IconButton label="Share" icon={<Share2 aria-hidden="true" size={20} />} />
            <IconButton label="Add" variant="secondary" icon={<Plus aria-hidden="true" size={20} />} />
          </div>
        </Section>

        <Section id="cards" title="Cards, badges and avatars">
          <div className="grid gap-4 md:grid-cols-2">
            <Card as="article" className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                <Badge tone="brand">Workshop</Badge>
                <Badge tone="accent">Featured</Badge>
              </div>
              <h3 className="text-card-heading">Sample session title</h3>
              <p className="text-meta">9:00 AM to 10:30 AM · Sample room</p>
              <div className="flex items-center gap-2">
                <Avatar name="Sample Speaker" size="sm" decorative />
                <span className="text-secondary">Sample Speaker</span>
              </div>
            </Card>
            <Card className="flex flex-col gap-3">
              <div className="flex flex-wrap gap-2">
                <Badge>Neutral</Badge>
                <Badge tone="success">Success</Badge>
                <Badge tone="warning">Rescheduled</Badge>
                <Badge tone="error">Canceled</Badge>
                <Badge tone="info">Info</Badge>
              </div>
              <div className="flex items-center gap-3">
                <Avatar name="Alex Rivera" size="sm" />
                <Avatar name="Jordan Lee" />
                <Avatar name="Sam" size="lg" />
              </div>
            </Card>
          </div>
        </Section>

        <Section id="forms" title="Form inputs">
          <div className="grid gap-4 md:grid-cols-2">
            <TextInput label="Name" hint="As it should appear to other attendees." placeholder="Full name" />
            <TextInput label="Email" type="email" error="Enter a valid email address." defaultValue="invalid@" />
            <SearchInput label="Search sessions" placeholder="Search sessions" />
            <Select
              label="Track"
              placeholder="All tracks"
              options={[
                { value: 'a', label: 'Track A' },
                { value: 'b', label: 'Track B' },
              ]}
            />
            <TextInput label="Disabled field" disabled defaultValue="Not editable" />
          </div>
        </Section>

        <Section id="navigation" title="Navigation states">
          <Tabs
            label="Sample days"
            items={[
              { id: 'd1', label: 'Day 1', content: <p className="text-secondary">Day 1 content.</p> },
              { id: 'd2', label: 'Day 2', content: <p className="text-secondary">Day 2 content.</p> },
              { id: 'd3', label: 'Day 3', content: <p className="text-secondary">Day 3 content.</p> },
              { id: 'd4', label: 'Disabled', content: null, disabled: true },
            ]}
          />
          <div className="relative h-24 max-w-sm overflow-hidden rounded-card border border-border [transform:translateZ(0)]">
            <div className="[&>nav]:!absolute [&>nav]:!block">
              <BottomNavigation items={attendeeNavItems} conferenceSlug="preview" />
            </div>
          </div>
          <p className="text-meta">
            Icons: <House aria-hidden="true" size={14} className="inline" /> Home,{' '}
            <CalendarDays aria-hidden="true" size={14} className="inline" /> Schedule,{' '}
            <Bookmark aria-hidden="true" size={14} className="inline" /> My Agenda,{' '}
            <Users aria-hidden="true" size={14} className="inline" /> Attendees,{' '}
            <Ellipsis aria-hidden="true" size={14} className="inline" /> More
          </p>
        </Section>

        <Section id="feedback" title="Loading, empty, error and alerts">
          <div className="grid gap-4 md:grid-cols-2">
            <Card>
              <LoadingState label="Loading sessions" />
            </Card>
            <Card className="flex flex-col gap-3">
              <Skeleton className="h-5 w-2/3" />
              <Skeleton className="h-4 w-1/2" />
              <Skeleton className="h-4 w-5/6" />
            </Card>
            <EmptyState
              headingLevel={3}
              icon={<Bookmark size={24} />}
              title="Nothing here yet"
              description="Empty state with an optional action."
              action={<Button variant="secondary">Action</Button>}
            />
            <ErrorState description="The schedule could not be loaded." onRetry={() => undefined} />
          </div>
          <div className="flex flex-col gap-3">
            <Alert tone="info" title="Information">Neutral informational message.</Alert>
            <Alert tone="success" title="Success">Action completed.</Alert>
            <Alert tone="warning" title="Warning">Session moved to a new room.</Alert>
            <Alert tone="error" title="Urgent">Session canceled.</Alert>
          </div>
          <div>
            <Button variant="secondary" onClick={() => setDialogOpen(true)}>
              Open dialog
            </Button>
            <Dialog
              open={dialogOpen}
              onClose={() => setDialogOpen(false)}
              title="Sample dialog"
              description="Native dialog with focus containment and Escape to close."
              footer={
                <>
                  <Button variant="secondary" onClick={() => setDialogOpen(false)}>
                    Cancel
                  </Button>
                  <Button onClick={() => setDialogOpen(false)}>Confirm</Button>
                </>
              }
            />
          </div>
        </Section>

        <Section id="layout" title="Responsive layout">
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {[1, 2, 3].map((n) => (
              <Card key={n} className="flex flex-col gap-2">
                <h3 className="text-card-heading">Column {n}</h3>
                <p className="text-secondary">One column on phones, two on tablets, three on desktop.</p>
              </Card>
            ))}
          </div>
        </Section>
      </main>
    </div>
  )
}

/** Standalone app with its own router so navigation states can be shown in a fixed state. */
export function DesignPreviewApp() {
  return (
    <MemoryRouter initialEntries={['/c/preview/schedule']}>
      <DesignPreviewPage />
    </MemoryRouter>
  )
}
