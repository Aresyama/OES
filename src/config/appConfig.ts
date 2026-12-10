/** Platform-level configuration (not conference-specific). */
export interface AppConfig {
  /** MeetCairn is the platform; each conference keeps its own branding. */
  productName: string
  tagline: string
  /** Conference the root route redirects to during development. */
  demoConferenceSlug: string
  supabase: {
    url: string | null
    publishableKey: string | null
  }
  /** Public Cloudflare Turnstile site key; null disables the sign-in security check. */
  turnstileSiteKey: string | null
}

function readEnv(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

export const appConfig: AppConfig = {
  productName: 'MeetCairn',
  tagline: 'Find your way through every event.',
  demoConferenceSlug: 'oes2027',
  supabase: {
    url: readEnv(import.meta.env.VITE_SUPABASE_URL),
    publishableKey: readEnv(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY),
  },
  turnstileSiteKey: readEnv(import.meta.env.VITE_TURNSTILE_SITE_KEY),
}
