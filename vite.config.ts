import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// Cloudflare Pages sets CF_PAGES_BRANCH during builds. On the hosted
// development branch, enable the prototype preview-time control (never on
// any other branch unless explicitly configured).
if (process.env.CF_PAGES_BRANCH === 'development' && process.env.VITE_ENABLE_PROTOTYPE_TOOLS === undefined) {
  process.env.VITE_ENABLE_PROTOTYPE_TOOLS = 'true'
}

export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test/setup.ts'],
    css: false,
  },
})
