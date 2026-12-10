import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import type { Plugin } from 'vite'

/** Files from public/ that belong to the installable application shell. */
const PUBLIC_SHELL = ['/manifest.webmanifest', '/icons/icon.svg', '/icons/icon-192.png', '/icons/icon-512.png', '/icons/icon-maskable-512.png', '/icons/apple-touch-icon.png']

/** Build outputs that are part of the shell: the HTML entry and hashed scripts, styles and fonts. */
export const isShellAsset = (fileName: string) => fileName === 'index.html' || /^assets\/.+\.(js|css|woff2)$/.test(fileName)

/**
 * Emits dist/sw.js from pwa/service-worker.js with this build's explicit
 * precache list and a build id derived from its content. Disabled with
 * VITE_SERVICE_WORKER=off, which instead ships a worker that removes itself
 * and its caches (rollback through the normal deployment process).
 */
export function serviceWorkerPlugin(): Plugin {
  return {
    name: 'conferenceapp-service-worker',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.keys(bundle).filter(isShellAsset).sort()
      const precache = [...files.map((f) => `/${f}`), ...PUBLIC_SHELL]
      const buildId = createHash('sha256').update(files.join('\n')).digest('hex').slice(0, 16)
      const template = readFileSync(new URL('./service-worker.js', import.meta.url), 'utf8')
      const source =
        process.env.VITE_SERVICE_WORKER === 'off'
          ? readFileSync(new URL('./service-worker-remove.js', import.meta.url), 'utf8')
          : template.replace('__BUILD_ID__', JSON.stringify(buildId)).replace('__PRECACHE__', JSON.stringify(precache))
      this.emitFile({ type: 'asset', fileName: 'sw.js', source })
    },
  }
}
