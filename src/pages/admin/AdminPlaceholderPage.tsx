import { ShieldAlert } from 'lucide-react'
import { Link } from 'react-router'
import { Alert } from '../../components/ui/Alert'
import { appConfig } from '../../config/appConfig'
import { useDocumentTitle } from '../../hooks/useDocumentTitle'

/**
 * Placeholder only. No administrative functionality exists and no
 * authorization is enforced yet; this route must not be presented as secure.
 * Deliberately neutral styling, distinct from the branded attendee shell.
 */
export function AdminPlaceholderPage() {
  useDocumentTitle('Administration', appConfig.productName)

  return (
    <div className="min-h-dvh bg-[#f3f4f6] text-text">
      <header className="bg-[#1f2933] px-4 py-3 text-white md:px-8">
        <p className="flex items-center gap-2 text-label font-semibold">
          <ShieldAlert aria-hidden="true" size={18} />
          {appConfig.productName} administration
        </p>
      </header>
      <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-10 md:px-8">
        <h1 className="text-page-title">Administration</h1>
        <Alert tone="warning" title="Not available">
          Administrative tools are not available. Authentication and authorization have not been
          implemented yet.
        </Alert>
        <Link to="/" className="self-start font-semibold text-[#1f2933] underline underline-offset-4">
          Return to the attendee app
        </Link>
      </main>
    </div>
  )
}
