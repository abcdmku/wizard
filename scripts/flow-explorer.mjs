import { copyFileSync, mkdirSync, writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { fileURLToPath } from 'node:url'
import { build } from 'esbuild'
import { describeRoute } from './lib/flow-routes.mjs'
import { loadFlows } from './lib/load-flows.mjs'

// Generate static files, so both the reviewer and Playwright can open the same page offline.
const source = new URL('../e2e/', import.meta.url)
const dir = new URL('.cache/', source)
const out = (file) => fileURLToPath(new URL(file, dir))
mkdirSync(dir, { recursive: true })

const modules = new Set()
const catalog = (await loadFlows()).map(({ slug, source, graph, fixtures, plan }) => {
  const runs = fixtures.map(({ module, index, title }, i) => {
    modules.add(module)
    return { kind: 'run', id: `${slug}/run/${i + 1}`, title, module, index }
  })
  const describe = describeRoute(graph)
  const routes = plan.cases.map((route, i) => ({
    kind: 'route',
    id: `${slug}/route/${i + 1}`,
    ...describe(route),
  }))
  // The page draws structure. Schemas and warnings are on the guide page.
  const nodes = graph.nodes.map(({ input, output, meta, child, ...step }) => ({
    ...step,
    ...(child ? { child: { name: child.name, version: child.version } } : {}),
  }))
  return {
    slug,
    source,
    graph: { ...graph, nodes, schemas: { events: {} }, warnings: [] },
    notes: plan.limited ? plan.notes.filter((note) => !note.startsWith('One target')) : [],
    coverage: plan.coverage,
    cases: [...runs, ...routes],
  }
})
if (!catalog.length) throw new Error('No wizard definitions found')
const json = JSON.stringify(catalog)
writeFileSync(new URL('catalog.json', dir), json)
writeFileSync(new URL('catalog.js', dir), `const catalog = ${json}\n`)

/** Give the wizards a `defineWizard` that reports its runs. The recorder itself gets the real one. */
const recorder = fileURLToPath(new URL('recorder.ts', source))
const recordRuns = {
  name: 'record-runs',
  setup({ onResolve }) {
    onResolve({ filter: /^@openwizard\/core$/ }, ({ importer }) =>
      importer === recorder ? undefined : { path: recorder },
    )
  },
}

const options = {
  bundle: true,
  tsconfig: 'tsconfig.source.json',
  conditions: ['development'],
  minify: true,
  target: 'es2022',
}
const files = [...modules]
const suites = files.map((file, i) => `${JSON.stringify(file)}: cases${i}`)
await Promise.all([
  // The wizards and their services are a separate script. Looking at a map should not load them.
  build({
    ...options,
    stdin: {
      contents: [
        `import { watchCase } from './recorder.ts'`,
        ...files.map((file, i) => `import cases${i} from ${JSON.stringify(`./fixtures/${file}`)}`),
        `window.tests = { suites: { ${suites} }, watchCase }`,
      ].join('\n'),
      resolveDir: fileURLToPath(source),
    },
    plugins: [recordRuns],
    outfile: out('runtime.js'),
  }),
  build({
    ...options,
    entryPoints: { explorer: fileURLToPath(new URL('explorer/main.ts', source)) },
    outdir: fileURLToPath(dir),
  }),
  build({
    ...options,
    entryPoints: { explorer: fileURLToPath(new URL('explorer/styles/index.css', source)) },
    external: ['*.woff2'],
    outdir: fileURLToPath(dir),
  }),
])
copyFileSync(new URL('explorer/index.html', source), new URL('index.html', dir))

// Keep the explorer self-contained, including when opened over file://.
for (const asset of ['symbol.svg', 'favicon.svg']) {
  copyFileSync(new URL(`../packages/docs/public/brand/${asset}`, import.meta.url), out(asset))
}

const docs = createRequire(new URL('../packages/docs/package.json', import.meta.url))
for (const font of ['geist', 'geist-mono'])
  copyFileSync(
    docs.resolve(`@fontsource-variable/${font}/files/${font}-latin-wght-normal.woff2`),
    out(`${font}.woff2`),
  )

const total = catalog.flatMap((flow) => flow.cases).length
const runs = catalog.flatMap((flow) => flow.cases.filter((item) => item.kind === 'run')).length
console.log(
  `[flows] ${catalog.length} workflows, ${runs} cases, ${total - runs} routes\n${new URL('index.html', dir)}`,
)
