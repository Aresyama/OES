import type { CSSProperties } from 'react'
import type { ConferenceBranding } from './types'

/** Maps conference branding onto the overridable --brand-* design tokens. */
export function brandingToCssVariables(branding: ConferenceBranding): CSSProperties {
  return {
    '--brand-primary': branding.primaryColor,
    '--brand-secondary': branding.secondaryColor,
    '--brand-accent': branding.accentColor,
    '--brand-subtle': branding.subtleColor,
    '--brand-background': branding.backgroundColor,
  } as CSSProperties
}
