const repository = import.meta.env.VITE_GITHUB_REPOSITORY ?? 'abcdmku/wizard'

const sourceUrl = import.meta.env.VITE_SOURCE_URL

export const site = {
  name: 'OpenWizard',
  tagline: 'Workflows that document your business logic.',
  /** Used in search results. */
  description:
    'OpenWizard runs your workflows and generates diagrams and guides from the same code. See what happens when an order goes 48 hours without approval.',
  shareImage: `https://${repository.split('/')[0]}.github.io${withBase('/brand/cover.jpg')}`,
  repositoryUrl: `https://github.com/${repository}`,
  /** Files of the branch this site was built from. */
  sourceUrl,
  editBase: `${sourceUrl}/packages/docs`,
  npmUrl: 'https://www.npmjs.com/package/@openwizard/core',
  installCommand: 'npm i @openwizard/core',
} as const

/** Prefix a site-absolute path with the deployment base (`/typedoc/` → `/wizard/typedoc/` on Pages). */
export function withBase(pathname: string): string {
  const base = (import.meta.env.BASE_URL || '/').replace(/\/$/, '')
  return pathname.startsWith('/') && !pathname.startsWith('//') ? `${base}${pathname}` : pathname
}
