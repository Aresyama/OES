import { render } from '@testing-library/react'
import axe from 'axe-core'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { routes } from '../app/routes'
import { DEMO_USER } from '../prototype/prototypeConfig'
import { clockPreviewKey, demoSessionKey } from '../state/agendaStorage'
import { setStoredValue } from '../state/localStore'

export function renderRoute(path: string) {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const result = render(<RouterProvider router={router} />)
  return { router, ...result }
}

export function signInDemo() {
  setStoredValue(demoSessionKey, { userId: DEMO_USER.id })
}

/** Development-only time simulation (preview moment id from the sample dataset). */
export function previewTime(momentId: string) {
  setStoredValue(clockPreviewKey, momentId)
}

/**
 * Runs axe-core against the rendered document. jsdom does not apply CSS, so
 * color contrast and landmark uniqueness (the mobile and desktop navigation are
 * both in the DOM but only one is ever displayed) are checked in a real browser.
 */
export async function axeViolations(root: Element = document.body) {
  const results = await axe.run(root, {
    rules: { 'color-contrast': { enabled: false }, 'landmark-unique': { enabled: false } },
  })
  return results.violations.map((v) => `${v.id}: ${v.help} (${v.nodes.length})`)
}
