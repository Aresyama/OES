import { ExternalLink as ExternalIcon } from 'lucide-react'
import type { ReactNode } from 'react'
import { cn } from '../../lib/cn'
import { safeHttpUrl } from '../../lib/url'

interface ExternalLinkProps {
  href: string | null | undefined
  children: ReactNode
  className?: string
}

/** Opens a validated http(s) address in a new tab without giving it access to this page. Renders nothing otherwise. */
export function ExternalLink({ href, children, className }: ExternalLinkProps) {
  const url = safeHttpUrl(href)
  if (!url) return null
  return (
    <a
      href={url}
      target="_blank"
      rel="noopener noreferrer"
      className={cn('inline-flex min-h-11 items-center gap-1.5 font-semibold text-brand underline underline-offset-4', className)}
    >
      {children}
      <ExternalIcon aria-hidden="true" size={16} />
      <span className="sr-only"> (opens in a new tab)</span>
    </a>
  )
}
