import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Cloudflare Pages sets CF_PAGES_BRANCH during builds. On the hosted
// development branch, enable prototype mode and its preview-time control.
// Every other build (including any future production build) has prototype
// mode OFF unless explicitly configured.
if (process.env.CF_PAGES_BRANCH === 'development') {
  process.env.VITE_ENABLE_PROTOTYPE ??= 'true'
  process.env.VITE_ENABLE_PROTOTYPE_TOOLS ??= 'true'
}
// Explicit defaults make the flags build-time constants, so builds without
// prototype mode drop the sample data entirely (dead-code elimination).
process.env.VITE_ENABLE_PROTOTYPE ??= 'false'
process.env.VITE_ENABLE_PROTOTYPE_TOOLS ??= 'false'

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
