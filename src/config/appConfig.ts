/** Platform-level configuration (not conference-specific). */
export interface AppConfig {
  productName: string
  /** Conference the root route redirects to during development. */
  demoConferenceSlug: string
  supabase: {
    url: string | null
    publishableKey: string | null
  }
}

function readEnv(value: string | undefined): string | null {
  const trimmed = value?.trim()
  return trimmed ? trimmed : null
}

export const appConfig: AppConfig = {
  productName: 'ConferenceApp',
  demoConferenceSlug: 'oes2027',
  supabase: {
    url: readEnv(import.meta.env.VITE_SUPABASE_URL),
    publishableKey: readEnv(import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY),
  },
}
