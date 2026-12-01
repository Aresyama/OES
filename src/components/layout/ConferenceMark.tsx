import { cn } from '../../lib/cn'
import { initialsFor } from '../../lib/initials'
import type { ConferenceConfig } from '../../conference/types'

interface ConferenceMarkProps {
  conference: Pick<ConferenceConfig, 'shortName' | 'branding'>
  size?: 'sm' | 'md'
}

/** Conference logo, or a temporary monogram when no logo is configured. */
export function ConferenceMark({ conference, size = 'sm' }: ConferenceMarkProps) {
  const dimension = size === 'sm' ? 'size-9' : 'size-11'
  if (conference.branding.logoUrl) {
    return <img src={conference.branding.logoUrl} alt="" className={cn(dimension, 'shrink-0 rounded-button object-contain')} />
  }
  return (
    <span
      aria-hidden="true"
      className={cn(
        dimension,
        'inline-flex shrink-0 items-center justify-center rounded-button bg-brand text-label font-bold text-on-primary',
      )}
    >
      {initialsFor(conference.shortName)}
    </span>
  )
}
