import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import type { Plugin } from 'vite'

/**
 * Installed-application branding chosen at build time (VITE_INSTALL_BRAND,
 * default `meetcairn`). A brand is a folder in branding/<id>/ with brand.json
 * and icons/. The plugin generates /manifest.webmanifest, serves or emits the
 * brand's icons under /icons/, and fills the brand placeholders in index.html.
 * The manifest identity (id, start_url, scope) never changes between brands,
 * so switching brands updates an installed app instead of creating a new one.
 * Conference branding inside the app (name, colors, uploaded logo) is separate
 * conference data managed in administration.
 */

const rootDir = join(import.meta.dirname ?? dirname(fileURLToPath(import.meta.url)), '..')
export const DEFAULT_INSTALL_BRAND = 'meetcairn'

export interface InstallBrand {
  id: string
  name: string
  shortName: string
  description: string
  themeColor: string
  backgroundColor: string
  favicon: { file: string; type: string }
  icons: string[]
}

const ICON_SIZES: Record<string, { sizes: string; purpose: 'any' | 'maskable' } | undefined> = {
  'icon-192.png': { sizes: '192x192', purpose: 'any' },
  'icon-512.png': { sizes: '512x512', purpose: 'any' },
  'icon-maskable-512.png': { sizes: '512x512', purpose: 'maskable' },
  'icon.svg': { sizes: 'any', purpose: 'any' },
}

export function resolveInstallBrandId(value = process.env.VITE_INSTALL_BRAND): string {
  const id = value?.trim() || DEFAULT_INSTALL_BRAND
  if (!/^[a-z0-9-]+$/.test(id)) throw new Error(`Invalid VITE_INSTALL_BRAND: ${id}`)
  return id
}

export function loadInstallBrand(id = resolveInstallBrandId()): InstallBrand {
  const brand = JSON.parse(readFileSync(join(rootDir, 'branding', id, 'brand.json'), 'utf8')) as Omit<InstallBrand, 'id'>
  for (const color of [brand.themeColor, brand.backgroundColor]) {
    if (!/^#[0-9a-f]{6}$/i.test(color)) throw new Error(`Brand ${id}: invalid color ${color}`)
  }
  for (const required of ['icon-192.png', 'icon-512.png', 'icon-maskable-512.png', 'apple-touch-icon.png']) {
    if (!brand.icons.includes(required)) throw new Error(`Brand ${id}: missing ${required}`)
  }
  return { id, ...brand }
}

export const brandIconPath = (brand: InstallBrand, file: string) => join(rootDir, 'branding', brand.id, 'icons', file)

const mimeType = (file: string) => (file.endsWith('.svg') ? 'image/svg+xml' : file.endsWith('.ico') ? 'image/x-icon' : 'image/png')

export function buildManifest(brand: InstallBrand) {
  return {
    id: '/',
    name: brand.name,
    short_name: brand.shortName,
    description: brand.description,
    lang: 'en',
    dir: 'ltr',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: brand.backgroundColor,
    theme_color: brand.themeColor,
    categories: ['events', 'productivity'],
    icons: brand.icons.flatMap((file) => {
      const meta = ICON_SIZES[file]
      return meta ? [{ src: `/icons/${file}`, sizes: meta.sizes, type: mimeType(file), purpose: meta.purpose }] : []
    }),
  }
}

const escapeHtml = (value: string) => value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

export function brandHtml(html: string, brand: InstallBrand) {
  return html
    .replaceAll('%BRAND_NAME%', escapeHtml(brand.name))
    .replaceAll('%BRAND_SHORT_NAME%', escapeHtml(brand.shortName))
    .replaceAll('%BRAND_DESCRIPTION%', escapeHtml(brand.description))
    .replaceAll('%BRAND_THEME_COLOR%', brand.themeColor)
    .replaceAll('%BRAND_FAVICON%', `/icons/${brand.favicon.file}`)
    .replaceAll('%BRAND_FAVICON_TYPE%', brand.favicon.type)
}

/** Shell files contributed by the brand (precached by the service worker). */
export const brandShellFiles = (brand: InstallBrand) => ['/manifest.webmanifest', ...brand.icons.map((file) => `/icons/${file}`)]

export function installBrandPlugin(): Plugin {
  const brand = loadInstallBrand()
  const manifest = `${JSON.stringify(buildManifest(brand), null, 2)}\n`
  return {
    name: 'conferenceapp-install-brand',
    transformIndexHtml: (html) => brandHtml(html, brand),
    configureServer(server) {
      server.middlewares.use((req, res, next) => {
        const path = req.url?.split('?')[0] ?? ''
        if (path === '/manifest.webmanifest') {
          res.setHeader('Content-Type', 'application/manifest+json')
          res.end(manifest)
          return
        }
        const icon = /^\/icons\/([\w.-]+)$/.exec(path)?.[1]
        if (icon && brand.icons.includes(icon)) {
          res.setHeader('Content-Type', mimeType(icon))
          res.end(readFileSync(brandIconPath(brand, icon)))
          return
        }
        next()
      })
    },
    generateBundle() {
      this.emitFile({ type: 'asset', fileName: 'manifest.webmanifest', source: manifest })
      for (const file of brand.icons) this.emitFile({ type: 'asset', fileName: `icons/${file}`, source: readFileSync(brandIconPath(brand, file)) })
    },
  }
}
