import assert from 'node:assert/strict'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { test } from 'node:test'
import { discoverFlows } from './lib/discover-flows.mjs'

const definition = `import { defineWizard } from '@openwizard/core'
  export const approve = defineWizard({}, () => ({}))`

function checkout(t) {
  const root = mkdtempSync(join(tmpdir(), 'openwizard-discovery-'))
  t.after(() => rmSync(root, { recursive: true, force: true }))
  function write(path, content = definition) {
    const file = join(root, path)
    mkdirSync(dirname(file), { recursive: true })
    writeFileSync(file, content)
    return file
  }
  return { root, write }
}

test('discovers added and removed definitions without executing modules', async (t) => {
  const { root, write } = checkout(t)
  const agent = 'packages/docs/snippets/agents/review.ts'
  write(agent, `${definition}\nthrow new Error('must not be imported during discovery')`)
  const system = 'systems/01-support/packages/app/src/triage.tsx'
  const file = write(
    system,
    `import { defineWizard as create } from '@openwizard/core'
    const build = () => create({}, () => ({}))
    const triage = build() satisfies Wizard
    export { triage as ticketFlow }`,
  )
  assert.deepEqual(await discoverFlows(root), {
    approve: [agent, 'approve'],
    support: [system, 'ticketFlow'],
  })
  rmSync(file)
  assert.deepEqual(await discoverFlows(root), { approve: [agent, 'approve'] })
})

test('finds direct definitions and local factories, omitting children and other exports', async (t) => {
  const { root, write } = checkout(t)
  const source = 'examples/22-widget/src/defs.ts'
  write(
    source,
    `import * as ow from '@openwizard/core'
    export const inner = ow.defineWizard({}, () => ({}))
    export function make() {
      return ow.defineWizard({}, ({ child }) => child(inner, {}))
    }
    export const alpha = make()
    export const alphaV2 = ow.defineWizard({}, () => ({}))
    export const page = toMarkdown(inspect(alpha))
    export const start = () => alpha.create({})`,
  )
  assert.deepEqual(await discoverFlows(root), {
    '22-alpha': [source, 'alpha'],
    '22-alpha-v2': [source, 'alphaV2'],
  })
})

test('only suppresses children wired through a wizard builder', async (t) => {
  const { root, write } = checkout(t)
  const source = 'examples/20-nesting/src/flow.ts'
  write(
    source,
    `${definition}
    export const sub = defineWizard({}, () => ({}))
    export const outer = defineWizard({}, ({ child: embed }) => embed(sub, {}))
    export const parent = defineWizard({}, (builder) => builder.child(outer, {}))
    export const separate = defineWizard({}, () => child(approve))`,
  )
  assert.deepEqual(await discoverFlows(root), {
    '20-approve': [source, 'approve'],
    '20-parent': [source, 'parent'],
    '20-separate': [source, 'separate'],
  })
})

test('ignores tests, build trees, unrelated packages, re-exports and non-wizard calls', async (t) => {
  const { root, write } = checkout(t)
  for (const path of [
    'src/flow.test.ts',
    'src/flow.spec.tsx',
    'src/type.test-d.ts',
    'tests/flow.ts',
    'node_modules/example/src/flow.ts',
    'build/flow.ts',
    'dist/flow.ts',
    '.output/flow.ts',
    'playwright-report/flow.ts',
    'test-results/flow.ts',
    'coverage/flow.ts',
  ])
    write(`examples/99-ignored/${path}`)
  write('packages/docs/snippets/learn/flow.ts')
  write('systems/02-demo/other.ts', definition.replace('@openwizard/core', 'something-else'))
  write('systems/02-demo/barrel.ts', "export { defineWizard } from '@openwizard/core'")
  write(
    'systems/02-demo/start.ts',
    `import { defineWizard } from '@openwizard/core'
    export const unrelated = 123
    const privateWizard = defineWizard({}, () => ({}))
    privateWizard.run({})`,
  )
  assert.deepEqual(await discoverFlows(root), {})
})

test('identical export names in different files cannot overwrite each other', async (t) => {
  const { root, write } = checkout(t)
  const first = 'examples/05-shop/src/orders/flow.ts'
  const second = 'examples/05-shop/src/returns/flow.ts'
  write(second)
  write(first)
  const flows = await discoverFlows(root)
  assert.deepEqual(Object.values(flows), [
    [first, 'approve'],
    [second, 'approve'],
  ])
  assert.deepEqual(Object.keys(flows), Object.keys(await discoverFlows(root)))
})

test('a system keeps its main page as other definitions are added', async (t) => {
  const { root, write } = checkout(t)
  const main = 'systems/05-shop/src/flow.ts'
  const first = 'systems/05-shop/src/orders/review.ts'
  const second = 'systems/05-shop/src/returns/review.ts'
  write(main)
  assert.deepEqual((await discoverFlows(root)).shop, [main, 'approve'])
  write(first)
  write(second)
  const flows = await discoverFlows(root)
  assert.deepEqual(flows.shop, [main, 'approve'])
  assert.deepEqual(Object.values(flows), [
    [main, 'approve'],
    [first, 'approve'],
    [second, 'approve'],
  ])
})

test('a parse error stops generation before missing definitions appear to be deleted', async (t) => {
  const { root, write } = checkout(t)
  write('systems/05-shop/src/flow.ts', definition.replace('approve', ''))
  await assert.rejects(discoverFlows(root), /systems\/05-shop\/src\/flow\.ts:2/)
})

test('unresolvable page collisions identify both conflicting exports', async (t) => {
  const { root, write } = checkout(t)
  write(
    'examples/55-sales/src/flow.ts',
    `${definition}
    export const placeOrder = defineWizard({}, () => ({}))
    export const place_order = defineWizard({}, () => ({}))`,
  )
  await assert.rejects(discoverFlows(root), /place_order.*placeOrder/)
})

test('discovers the repository factories and keeps child wizards in the parent page', async () => {
  const flows = await discoverFlows()
  assert.equal(flows.fleet[1], 'deliveryFlow')
  assert.equal(flows['07-pipeline'][1], 'pipeline')
  assert.equal(flows['04-approval-v2'][1], 'approvalV2')
  assert.equal(flows.refund[1], 'refund')
  for (const slug of ['06-order', '09-checkout']) {
    const [source] = flows[slug]
    assert.ok(
      !Object.values(flows).some(([path, name]) => path === source && name === 'fulfilment'),
    )
  }
})
