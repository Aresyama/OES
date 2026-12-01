import { FlaskConical } from 'lucide-react'
import { useId } from 'react'
import { Link } from 'react-router'
import { conferencePath } from '../../conference/paths'
import { PROTOTYPE_LABEL, prototypeEnabled, prototypeToolsEnabled } from '../../prototype/prototypeConfig'
import { useClock } from '../../state/contexts'

/** Persistent prototype indicator, plus the development-only time simulation control. */
export function PrototypeBanner({ conferenceSlug }: { conferenceSlug: string }) {
  const { moments, previewId, setPreviewId } = useClock()
  const selectId = useId()
  if (!prototypeEnabled) return null

  return (
    <aside aria-label="Prototype notice" className="border-b border-warning-border bg-warning-bg text-warning">
      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 py-1.5 pr-[max(var(--space-page-x),env(safe-area-inset-right))] pl-[max(var(--space-page-x),env(safe-area-inset-left))]">
        <p className="flex min-h-8 items-center gap-2 text-label">
          <FlaskConical aria-hidden="true" size={16} className="shrink-0" />
          <span>{PROTOTYPE_LABEL}</span>
          <Link to={conferencePath(conferenceSlug, 'help')} className="underline underline-offset-2">
            About
          </Link>
        </p>
        {prototypeToolsEnabled && moments.length > 0 && (
          <div className="flex items-center gap-2 text-label">
            <label htmlFor={selectId}>Preview time (prototype):</label>
            <select
              id={selectId}
              value={previewId ?? ''}
              onChange={(event) => setPreviewId(event.target.value || null)}
              className="min-h-8 rounded-button border border-warning-border bg-surface px-2 text-text"
            >
              <option value="">Real time</option>
              {moments.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.label}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>
    </aside>
  )
}
