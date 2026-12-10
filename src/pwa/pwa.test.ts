import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { isShellAsset, serviceWorkerPlugin } from '../../pwa/serviceWorkerPlugin'
import { detectInstallPlatform, installInstructions } from './installPlatform'
import { applyUpdate, isStandalone, resetPwaStateForTests, usePwaState } from './pwaState'
import { hasUnsavedWork, useUnsavedWork } from './unsavedWork'
import { renderHook } from '@testing-library/react'

const root = join(__dirname, '..', '..')
const read = (path: string) => readFileSync(join(root, path))
const manifest = JSON.parse(read('public/manifest.webmanifest').toString('utf8')) as Record<string, unknown>

function pngSize(path: string): [number, number] {
  const png = read(path)
  expect(png.subarray(1, 4).toString('ascii')).toBe('PNG')
  return [png.readUInt32BE(16), png.readUInt32BE(20)]
}

describe('web app manifest', () => {
  it('has a stable identity, platform name, standalone display and scope', () => {
    expect(manifest).toMatchObject({ id: '/', name: 'MeetCairn', short_name: 'MeetCairn', start_url: '/', scope: '/', display: 'standalone' })
    expect(manifest.description).toEqual(expect.any(String))
    expect(manifest.theme_color).toMatch(/^#[0-9a-f]{6}$/i)
    expect(manifest.background_color).toMatch(/^#[0-9a-f]{6}$/i)
  })

  it('lists 192 and 512 pixel icons and a maskable icon that exist with those sizes', () => {
    const icons = manifest.icons as Array<{ src: string; sizes: string; type: string; purpose?: string }>
    const find = (sizes: string, purpose: string) => icons.find((i) => i.sizes === sizes && (i.purpose ?? 'any') === purpose)
    for (const [sizes, purpose] of [['192x192', 'any'], ['512x512', 'any'], ['512x512', 'maskable']]) {
      const icon = find(sizes, purpose)
      expect(icon, `${sizes} ${purpose}`).toBeDefined()
      const [w, h] = pngSize(`public${icon!.src}`)
      expect(`${w}x${h}`).toBe(sizes)
    }
  })

  it('is linked from the HTML with theme color and an Apple touch icon (180 px)', () => {
    const html = read('index.html').toString('utf8')
    expect(html).toContain('<link rel="manifest" href="/manifest.webmanifest" crossorigin="use-credentials" />')
    expect(html).toContain(`<meta name="theme-color" content="${String(manifest.theme_color)}" />`)
    expect(html).toContain('rel="apple-touch-icon" href="/icons/apple-touch-icon.png"')
    expect(html).toContain('viewport-fit=cover')
    expect(pngSize('public/icons/apple-touch-icon.png')).toEqual([180, 180])
  })

  it('does not name a single conference as the permanent start destination', () => {
    expect(JSON.stringify(manifest)).not.toMatch(/\/c\/|oes2027/i)
  })
})

describe('service worker build', () => {
  const build = (bundle: Record<string, unknown>, env?: string) => {
    const emitted: Array<{ fileName: string; source: string }> = []
    const previous = process.env.VITE_SERVICE_WORKER
    if (env) process.env.VITE_SERVICE_WORKER = env
    const plugin = serviceWorkerPlugin() as unknown as { generateBundle: { order: string; handler: (this: unknown, o: unknown, b: Record<string, unknown>) => void } }
    expect(plugin.generateBundle.order).toBe('post')
    plugin.generateBundle.handler.call({ emitFile: (f: { fileName: string; source: string }) => emitted.push(f) }, {}, bundle)
    process.env.VITE_SERVICE_WORKER = previous
    return emitted[0]
  }
  const bundle = { 'index.html': {}, 'assets/index-abc.js': {}, 'assets/admin-def.js': {}, 'assets/index-x.css': {}, 'assets/inter-1.woff2': {}, 'assets/map.js.map': {}, 'assets/photo.png': {} }

  it('precaches only this build’s shell files with an explicit allowlist', () => {
    const sw = build(bundle)
    expect(sw.fileName).toBe('sw.js')
    const list = JSON.parse(/const PRECACHE = (\[.*\])/.exec(sw.source)![1]) as string[]
    expect(list).not.toContain('/index.html')
    expect(list).toEqual(expect.arrayContaining(['/', '/assets/index-abc.js', '/assets/admin-def.js', '/assets/index-x.css', '/assets/inter-1.woff2', '/manifest.webmanifest', '/icons/icon-192.png']))
    expect(list).not.toContain('/assets/map.js.map')
    expect(list).not.toContain('/assets/photo.png')
    expect(sw.source).toMatch(/const BUILD_ID = "[0-9a-f]{16}"/)
    expect(sw.source).not.toMatch(/const (BUILD_ID|PRECACHE) = __/)
  })

  it('changes the build id when the build changes', () => {
    const id = (b: Record<string, unknown>) => /const BUILD_ID = "(\w+)"/.exec(build(b).source)![1]
    expect(id(bundle)).not.toBe(id({ ...bundle, 'assets/index-new.js': {} }))
  })

  it('never intercepts cross-origin or non-GET requests and caches nothing at runtime', () => {
    const source = build(bundle).source
    expect(source).toContain("if (request.method !== 'GET') return")
    expect(source).toContain('if (url.origin !== self.location.origin) return')
    // The only cache writes happen while installing this build's precache list.
    expect(source.match(/cache\.put\(/g)).toHaveLength(1)
    expect(source).toMatch(/async function precache\(\)[\s\S]*cache\.put/)
    const code = source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')
    expect(code).not.toMatch(/supabase|storage\/v1|auth\/v1|rest\/v1/i)
    // Redirects (such as an access sign-in) and error responses are never stored.
    expect(source).toContain("redirect: 'error'")
    expect(source).toContain('!response.ok || response.redirected')
  })

  it('falls back to the cached shell only when the network request throws', () => {
    const source = build(bundle).source
    expect(source).toMatch(/try \{\s*return await fetch\(request\)\s*\} catch/)
  })

  it('can be rolled back with a self-removing worker', () => {
    const sw = build(bundle, 'off')
    expect(sw.source).toContain('self.registration.unregister()')
    expect(sw.source).not.toContain('PRECACHE')
  })

  it('classifies shell assets', () => {
    expect(isShellAsset('index.html')).toBe(true)
    expect(isShellAsset('assets/a.js')).toBe(true)
    expect(isShellAsset('robots.txt')).toBe(false)
  })

  it('is always revalidated by the host', () => {
    const headers = read('public/_headers').toString('utf8')
    expect(headers).toMatch(/\/sw\.js\s+Cache-Control: no-cache/)
  })
})

describe('installation guidance', () => {
  it('detects platforms for instructions only', () => {
    expect(detectInstallPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Version/18.0 Mobile/15E148 Safari/604.1')).toBe('ios-safari')
    expect(detectInstallPlatform('Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) CriOS/130.0 Mobile Safari/604.1')).toBe('ios-other')
    expect(detectInstallPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 5)).toBe('ios-safari')
    expect(detectInstallPlatform('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15', 0)).toBe('desktop-safari')
    expect(detectInstallPlatform('Mozilla/5.0 (Linux; Android 15) AppleWebKit/537.36 Chrome/130.0 Mobile Safari/537.36')).toBe('android')
    expect(detectInstallPlatform('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/130.0 Safari/537.36 Edg/130.0')).toBe('desktop-chromium')
    expect(detectInstallPlatform('Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0')).toBe('other')
  })

  it('has instructions for every platform', () => {
    for (const instructions of Object.values(installInstructions)) expect(instructions.steps.length).toBeGreaterThan(0)
    expect(installInstructions['ios-safari'].steps.join(' ')).toContain('Add to Home Screen')
  })

  it('detects standalone mode', () => {
    expect(isStandalone()).toBe(false)
    const original = window.matchMedia
    window.matchMedia = vi.fn((query: string) => ({ matches: query === '(display-mode: standalone)' }) as MediaQueryList)
    expect(isStandalone()).toBe(true)
    window.matchMedia = original
  })
})

describe('application updates', () => {
  it('never switch versions while unsaved or in-progress work exists', () => {
    const worker = { postMessage: vi.fn() } as unknown as ServiceWorker
    resetPwaStateForTests({ updateAvailable: true }, worker)
    const work = renderHook(({ when }) => useUnsavedWork(when), { initialProps: { when: true } })
    expect(hasUnsavedWork()).toBe(true)
    expect(applyUpdate()).toBe('blocked')
    expect(worker.postMessage).not.toHaveBeenCalled()
    work.rerender({ when: false })
    expect(hasUnsavedWork()).toBe(false)
    expect(applyUpdate()).toBe('updating')
    expect(worker.postMessage).toHaveBeenCalledWith({ type: 'SKIP_WAITING' })
    const state = renderHook(() => usePwaState())
    expect(state.result.current.updating).toBe(true)
    resetPwaStateForTests()
  })

  it('does nothing when no update is waiting', () => {
    resetPwaStateForTests()
    expect(applyUpdate()).toBe('none')
  })
})
