import type { HTMLAttributes } from 'react'
import { cn } from '../../lib/cn'

interface CardProps extends HTMLAttributes<HTMLElement> {
  as?: 'div' | 'section' | 'article' | 'li'
  padding?: 'none' | 'md'
}

export function Card({ as: Element = 'div', padding = 'md', className, ...rest }: CardProps) {
  return (
    <Element
      className={cn(
        'rounded-card border border-border bg-surface shadow-card',
        padding === 'md' && 'p-4 md:p-5',
        className,
      )}
      {...rest}
    />
  )
}
