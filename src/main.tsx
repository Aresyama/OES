import { StrictMode, type ReactNode } from 'react'
import { createRoot } from 'react-dom/client'
import { createBrowserRouter, RouterProvider } from 'react-router'
import { routes } from './app/routes'
import './index.css'
import { initPwa } from './pwa/pwaState'

initPwa()

const rootElement = document.getElementById('root')
if (!rootElement) throw new Error('Root element #root not found')
const root = createRoot(rootElement)

function mount(node: ReactNode) {
  root.render(<StrictMode>{node}</StrictMode>)
}

// Development-only design system preview. import.meta.env.DEV is statically
// false in production builds, so this branch and its import are removed.
if (import.meta.env.DEV && window.location.pathname === '/dev/design') {
  void import('./pages/dev/DesignPreviewPage').then(({ DesignPreviewApp }) => mount(<DesignPreviewApp />))
} else {
  mount(<RouterProvider router={createBrowserRouter(routes)} />)
}
