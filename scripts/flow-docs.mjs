// Only import definition modules. A project entry point can also start a server or run a wizard.
import { execFileSync } from 'node:child_process'
import { appendFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { toMarkdown, toSVG } from '@openwizard/core/inspect'
import { checkExamples } from './lib/check-flow-examples.mjs'
import { flowIndex, flowPage, reviewSummary, syncPages } from './lib/flow-docs.mjs'
import { loadFlows } from './lib/load-flows.mjs'

const check = process.argv.includes('--check')
const flows = await loadFlows()
const pages = new Map()
for (const flow of flows) {
  const image = `${flow.slug}.svg`
  // The page already has the name and the description right above the picture.
  pages.set(image, toSVG(flow.graph, { heading: false }))
  pages.set(`${flow.slug}.md`, flowPage(flow, toMarkdown(flow.graph, { image: `./${image}` })))
}
pages.set('README.md', flowIndex(flows))
if (process.argv.includes('--typecheck')) checkExamples(flows, pages)
const dir = fileURLToPath(new URL('../docs/flows/', import.meta.url))
const changes = syncPages(dir, pages, check)
if (changes.length && check) {
  for (const change of changes) console.error(`[flows] ${change}`)
  console.error('Run pnpm flows:gen and review git diff -- docs/flows.')
  process.exitCode = 1
} else {
  console.log(`[flows] ${flows.length} workflows, ${changes.length} files updated.`)
  const {
    FLOW_REVIEW_BASE,
    GITHUB_STEP_SUMMARY,
    GITHUB_SERVER_URL,
    GITHUB_REPOSITORY,
    GITHUB_SHA,
  } = process.env
  if (check && FLOW_REVIEW_BASE && GITHUB_STEP_SUMMARY) {
    const files = execFileSync(
      'git',
      ['diff', '--name-only', '-z', FLOW_REVIEW_BASE, 'HEAD', '--'],
      { encoding: 'utf8' },
    )
    const base = `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/blob/${GITHUB_SHA}`
    appendFileSync(GITHUB_STEP_SUMMARY, reviewSummary(flows, new Set(files.split('\0')), base))
  }
}
