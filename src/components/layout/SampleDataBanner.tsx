import { Database } from 'lucide-react'
import { sampleDataNotice } from '../../config/appMode'

export const SAMPLE_DATA_LABEL = 'Development site · Fictional sample conference data'

/** Live builds reading development data say so on every page. */
export function SampleDataBanner() {
  if (!sampleDataNotice) return null
  return (
    <aside aria-label="Development site notice" className="border-b border-warning-border bg-warning-bg text-warning">
      <p className="flex min-h-8 items-center gap-2 py-1.5 pr-[max(var(--space-page-x),env(safe-area-inset-right))] pl-[max(var(--space-page-x),env(safe-area-inset-left))] text-label">
        <Database aria-hidden="true" size={16} className="shrink-0" />
        <span>{SAMPLE_DATA_LABEL}</span>
      </p>
    </aside>
  )
}
