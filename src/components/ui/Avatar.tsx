import { useState } from 'react'
import { cn } from '../../lib/cn'
import { initialsFor } from '../../lib/initials'

const sizes = {
  sm: 'size-8 text-small',
  md: 'size-10 text-label',
  lg: 'size-14 text-section-heading',
} as const

interface AvatarProps {
  name: string
  src?: string | null
  size?: keyof typeof sizes
  /** Hide from assistive technology when the name is shown next to it. */
  decorative?: boolean
  className?: string
}

export function Avatar({ name, src, size = 'md', decorative = false, className }: AvatarProps) {
  const classes = cn(
    'inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full bg-brand-subtle font-semibold text-brand',
    sizes[size],
    className,
  )

  // An image that fails to load (for example an expired signed URL) falls back to initials.
  const [failedSrc, setFailedSrc] = useState<string | null>(null)
  if (src && src !== failedSrc) {
    return <img src={src} alt={decorative ? '' : name} className={cn(classes, 'object-cover')} onError={() => setFailedSrc(src)} />
  }

  return (
    <span
      className={classes}
      role={decorative ? undefined : 'img'}
      aria-label={decorative ? undefined : name}
      aria-hidden={decorative || undefined}
    >
      {initialsFor(name)}
    </span>
  )
}
