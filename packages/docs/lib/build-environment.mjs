/** Deployment path shared by Vite and generated static reference pages. */
export function resolveBasePath(env = process.env) {
  if (env.DOCS_BASE) return env.DOCS_BASE
  // Vite defaults to production for builds. Its NODE_ENV does not reach postbuild.
  if (env.GITHUB_ACTIONS !== 'true' || (env.NODE_ENV ?? 'production') !== 'production') return '/'
  const [owner, repo] = env.GITHUB_REPOSITORY?.split('/') ?? []
  return owner && repo && repo !== `${owner}.github.io` ? `/${repo}/` : '/'
}

/** The branch whose files the site links to, so a page never points at code it was not built from. */
export function resolveSourceBranch(env = process.env) {
  return env.GITHUB_ACTIONS === 'true' && env.GITHUB_REF_NAME ? env.GITHUB_REF_NAME : 'main'
}
