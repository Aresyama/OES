import { appConfig } from '../config/appConfig'
import { useDocumentTitle } from '../hooks/useDocumentTitle'

/**
 * Live builds without valid public Supabase configuration stop here. They
 * never fall back to fictional content or simulated sign-in.
 */
export function ConfigurationErrorPage() {
  useDocumentTitle('Unavailable', appConfig.productName)
  return (
    <main className="mx-auto flex min-h-dvh max-w-xl flex-col justify-center gap-3 px-6 py-12 text-text">
      <p className="text-label text-text-secondary">{appConfig.productName}</p>
      <h1 className="text-page-title">This site is not available right now</h1>
      <p className="text-body">
        The application has not been configured to connect to its service. Please try again later or contact the event
        organizers.
      </p>
    </main>
  )
}
