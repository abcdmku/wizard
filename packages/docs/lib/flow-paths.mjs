/** Site paths of the flow gallery, one per generated guide in `docs/flows`. */
import { readdirSync } from 'node:fs'
import { join } from 'node:path'

/** @param {string} repoRoot */
export function flowPaths(repoRoot) {
  const guides = readdirSync(join(repoRoot, 'docs/flows')).filter(
    (name) => name.endsWith('.md') && name !== 'README.md',
  )
  return ['/flows', ...guides.map((name) => `/flows/${name.slice(0, -3)}`)]
}
