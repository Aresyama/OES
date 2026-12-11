/**
 * Build-time checks for hosted release builds (Cloudflare Pages builds of any
 * branch other than `development`). A production build must state its
 * installed brand explicitly, run in live mode against a non-development
 * Supabase project, and never carry the development sample-data notice or
 * prototype tools. The build fails instead of silently falling back.
 * See docs/RELEASE_CANDIDATE.md.
 */

export const DEVELOPMENT_SUPABASE_REF = 'njrhqkhmeipbuqptesyx'

type Env = Record<string, string | undefined>

/** True for Cloudflare Pages builds that are not the hosted development branch. */
export function isHostedReleaseBuild(env: Env): boolean {
  return env.CF_PAGES === '1' && env.CF_PAGES_BRANCH !== undefined && env.CF_PAGES_BRANCH !== 'development'
}

/** Problems that make a hosted release build unsafe; empty when it may proceed. Call before defaults are applied. */
export function releaseBuildProblems(env: Env): string[] {
  const problems: string[] = []
  if (!env.VITE_INSTALL_BRAND?.trim()) problems.push('VITE_INSTALL_BRAND must be set explicitly (oes for the OES 2027 deployment)')
  if (env.VITE_APP_MODE !== 'live') problems.push('VITE_APP_MODE must be live')
  if (env.VITE_SAMPLE_DATA_NOTICE === 'true') problems.push('VITE_SAMPLE_DATA_NOTICE must not be true')
  if (env.VITE_ENABLE_PROTOTYPE_TOOLS === 'true') problems.push('VITE_ENABLE_PROTOTYPE_TOOLS must not be true')
  const url = env.VITE_SUPABASE_URL?.trim()
  if (!url) problems.push('VITE_SUPABASE_URL must be set')
  else if (url.includes(DEVELOPMENT_SUPABASE_REF)) problems.push('VITE_SUPABASE_URL points at the development project')
  if (!env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()) problems.push('VITE_SUPABASE_PUBLISHABLE_KEY must be set')
  return problems
}
