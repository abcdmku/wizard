const repository = import.meta.env.VITE_GITHUB_REPOSITORY ?? 'abcdmku/wizard'

const sourceUrl = import.meta.env.VITE_SOURCE_URL

export const site = {
  name: 'OpenWizard',
  tagline: 'Workflows that pick up where they left off.',
  /** Used in search results. */
  description:
    'Keep payments, approvals and onboarding moving through delays and outages. OpenWizard lets your TypeScript app retry failed steps and resume from saved progress, even days later.',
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
