import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'
import { isHostedReleaseBuild, releaseBuildProblems } from './deploy/releaseGuard.ts'
import { securityHeadersPlugin } from './deploy/securityHeadersPlugin.ts'
import { installBrandPlugin } from './pwa/installBrandPlugin.ts'
import { serviceWorkerPlugin } from './pwa/serviceWorkerPlugin.ts'

// Build-time mode flags (see src/config/appMode.ts).
//
// Cloudflare Pages sets CF_PAGES_BRANCH during builds. The hosted `development`
// branch labels its data as fictional, and takes its mode from the
// VITE_APP_MODE environment variable configured in Cloudflare (prototype when
// unset there, so the hosted prototype keeps working until live configuration
// exists).
//
// Every other build defaults to live mode, which fails safe without
// configuration and never contains fictional content. The dev server and
// tests keep prototype mode unless VITE_APP_MODE is set. Explicit defaults
// make the flags build-time constants, so builds without prototype mode drop
// the sample data entirely (dead-code elimination).
//
// Hosted builds of any other branch (production) must configure everything
// explicitly, including the installed brand; see deploy/releaseGuard.ts.
export default defineConfig(({ command }) => {
  if (command === 'build' && isHostedReleaseBuild(process.env)) {
    const problems = releaseBuildProblems(process.env)
    if (problems.length > 0) throw new Error(`Release build configuration refused:\n- ${problems.join('\n- ')}`)
  }
  if (process.env.CF_PAGES_BRANCH === 'development') {
    process.env.VITE_APP_MODE ??= 'prototype'
    process.env.VITE_SAMPLE_DATA_NOTICE ??= 'true'
    if (process.env.VITE_APP_MODE === 'prototype') process.env.VITE_ENABLE_PROTOTYPE_TOOLS ??= 'true'
    // The hosted development site demonstrates the OES deployment (docs/BRANDING.md).
    process.env.VITE_INSTALL_BRAND ??= 'oes'
  }
  if (command === 'build') process.env.VITE_APP_MODE ??= 'live'
  process.env.VITE_ENABLE_PROTOTYPE_TOOLS ??= 'false'
  process.env.VITE_SAMPLE_DATA_NOTICE ??= 'false'

  return {
    plugins: [react(), tailwindcss(), installBrandPlugin(), securityHeadersPlugin(), serviceWorkerPlugin()],
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.ts'],
      css: false,
    },
  }
})
