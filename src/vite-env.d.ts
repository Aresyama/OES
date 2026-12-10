/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  /** "prototype" or "live". Default: prototype on the dev server, live in builds. */
  readonly VITE_APP_MODE?: string
  /** "true" enables the prototype preview-time control in hosted prototype builds. */
  readonly VITE_ENABLE_PROTOTYPE_TOOLS?: string
  /** "true" labels live builds that read fictional development data. */
  readonly VITE_SAMPLE_DATA_NOTICE?: string
  /** "off" ships a worker that removes the installed service worker and its caches (rollback). */
  readonly VITE_SERVICE_WORKER?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
