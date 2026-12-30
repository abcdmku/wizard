/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_GITHUB_REPOSITORY?: string
  /** Set in `vite.config.ts`: where the files of the built branch are on GitHub. */
  readonly VITE_SOURCE_URL: string
}

interface ImportMeta {
  readonly env: ImportMetaEnv
}
