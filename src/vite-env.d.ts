/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL?: string
  readonly VITE_SUPABASE_PUBLISHABLE_KEY?: string
  /** Set to "false" to disable prototype sample data and demo sign-in. */
  readonly VITE_ENABLE_PROTOTYPE?: string
  /** "true" enables prototype preview-time control in hosted builds. */
  readonly VITE_ENABLE_PROTOTYPE_TOOLS?: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
