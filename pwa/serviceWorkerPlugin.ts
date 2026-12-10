import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

const templateDir = import.meta.dirname ?? dirname(fileURLToPath(import.meta.url))

/** Brand files (manifest and icons, emitted by installBrandPlugin) that belong to the installable application shell. */
export const isBrandShellAsset = (fileName: string) => fileName === 'manifest.webmanifest' || /^icons\/[\w.-]+$/.test(fileName)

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
    enforce: 'post',
    // After Vite's HTML plugin has added index.html to the bundle.
    generateBundle: {
      order: 'post',
      handler(_options, bundle: Record<string, unknown>) {
        const files = Object.keys(bundle).filter(isShellAsset).sort()
        const brandFiles = Object.keys(bundle).filter(isBrandShellAsset).sort()
        // The HTML entry is cached under its canonical URL '/' (Cloudflare Pages redirects /index.html to /).
        const precache = [...files.map((f) => (f === 'index.html' ? '/' : `/${f}`)), ...brandFiles.map((f) => `/${f}`)]
        // Hashed file names change with their content; brand files (icons, manifest) are hashed by content.
        const hash = createHash('sha256').update(files.join('\n')).update(brandFiles.join('\n'))
        for (const file of brandFiles) {
          const source = (bundle[file] as { source?: string | Uint8Array } | undefined)?.source
          if (source !== undefined) hash.update(source)
        }
        const buildId = hash.digest('hex').slice(0, 16)
        const source =
          process.env.VITE_SERVICE_WORKER === 'off'
            ? readFileSync(join(templateDir, 'service-worker-remove.js'), 'utf8')
            : readFileSync(join(templateDir, 'service-worker.js'), 'utf8')
                .replace('const BUILD_ID = __BUILD_ID__', `const BUILD_ID = ${JSON.stringify(buildId)}`)
                .replace('const PRECACHE = __PRECACHE__', `const PRECACHE = ${JSON.stringify(precache)}`)
        this.emitFile({ type: 'asset', fileName: 'sw.js', source })
      },
    },
  }
}
