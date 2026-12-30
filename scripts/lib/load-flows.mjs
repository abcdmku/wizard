import { readdirSync } from 'node:fs'
import { inspect } from '@openwizard/core/inspect'
import { discoverFlows } from './discover-flows.mjs'
import { attachFixtures } from './flow-docs.mjs'
import { planPaths } from './flow-paths.mjs'

/** Only import matched definition modules and test recipes. No run or hook is called here. */
export async function loadFlows() {
  const definitions = await discoverFlows()
  const flows = []
  for (const [slug, [source, name]] of Object.entries(definitions)) {
    const module = await import(new URL(`../../${source}`, import.meta.url))
    if (!module[name]) throw new Error(`${source} does not export ${name}`)
    const graph = inspect(module[name])
    flows.push({ slug, source, name, wizard: module[name], graph, plan: planPaths(graph) })
  }
  const dir = new URL('../../e2e/fixtures/', import.meta.url)
  const fixtures = []
  for (const module of readdirSync(dir).sort()) {
    if (!module.endsWith('.cases.ts')) continue
    const { default: cases } = await import(new URL(module, dir))
    for (const [index, { wizard, title, run, example }] of cases.entries()) {
      if (typeof run !== 'function') throw new Error(`Missing run() in ${module} for ${title}`)
      fixtures.push({ module, index, wizard, title, example })
    }
  }
  return attachFixtures(flows, fixtures)
}
