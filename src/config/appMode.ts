/**
 * Build-time application mode. Never derived from URL parameters, browser
 * storage or any other client-controlled input.
 *
 * - prototype: fictional local content, simulated sign-in, local persistence.
 *   Cannot reach Supabase authorization.
 * - live: real Supabase Auth and database authorization; requires public
 *   Supabase configuration and never falls back to fictional content.
 *
 * VITE_APP_MODE selects the mode explicitly. Without it, the local dev server
 * (and tests) use prototype mode and every build uses live mode, so a build
 * fails safe: no fictional content, no simulated sign-in.
 */
export type AppMode = 'prototype' | 'live'

export function resolveAppMode(explicit: string | undefined, isDevServer: boolean): AppMode {
  if (explicit === 'live' || explicit === 'prototype') return explicit
  return isDevServer ? 'prototype' : 'live'
}

// Written as a literal expression (same logic as resolveAppMode) so the bundler
// can fold it to a constant and drop prototype-only code from live builds.
export const appMode: AppMode =
  import.meta.env.VITE_APP_MODE === 'live'
    ? 'live'
    : import.meta.env.VITE_APP_MODE === 'prototype'
      ? 'prototype'
      : import.meta.env.DEV
        ? 'prototype'
        : 'live'

/**
 * Live builds that read development data set VITE_SAMPLE_DATA_NOTICE=true so
 * every page says the content is fictional (the hosted development site).
 */
export const sampleDataNotice = appMode === 'live' && import.meta.env.VITE_SAMPLE_DATA_NOTICE === 'true'
