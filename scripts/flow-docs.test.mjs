import assert from 'node:assert/strict'
import { mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { test } from 'node:test'
import { checkExamples } from './lib/check-flow-examples.mjs'
import { attachFixtures, flowIndex, flowPage, reviewSummary, syncPages } from './lib/flow-docs.mjs'

test('links changed definitions and generated pages at the reviewed commit only', () => {
  const flows = [
    { slug: 'checkout', source: 'src/checkout.ts', name: 'checkout', fixtures: [] },
    { slug: 'shipping', source: 'src/shipping.ts', name: 'ship', fixtures: [] },
    {
      slug: 'orders',
      source: 'src/order.ts',
      name: 'orders',
      fixtures: [{ module: 'orders.cases.ts' }],
    },
    { slug: 'returns', source: 'src/returns.ts', name: 'returns', fixtures: [] },
    { slug: 'other', source: 'src/other.ts', name: 'other', fixtures: [] },
  ]
  const base = 'https://example.com/org/repo/blob/1234'
  const changed = new Set([
    'src/checkout.ts',
    'docs/flows/shipping.md',
    'docs/flows/returns.svg',
    'e2e/fixtures/orders.cases.ts',
    'README.md',
  ])
  const summary = reviewSummary(flows, changed, base)
  assert.match(summary, /## Flow review/)
  assert.ok(summary.includes(`[checkout](${base}/docs/flows/checkout.md)`))
  assert.ok(summary.includes(`[ship](${base}/src/shipping.ts)`))
  assert.ok(summary.includes(`[orders](${base}/docs/flows/orders.md)`))
  assert.ok(summary.includes(`[returns](${base}/docs/flows/returns.md)`))
  assert.ok(!summary.includes('other'))
  assert.equal(reviewSummary(flows, new Set(), base), '')
})

test('checks missing, stale and orphaned pages without modifying the checkout', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'openwizard-pages-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const pages = new Map([['demo.md', '# Demo\n']])
  assert.deepEqual(syncPages(dir, pages, true), ['missing demo.md'])
  assert.deepEqual(readdirSync(dir), [])
  syncPages(dir, pages, false)
  const file = join(dir, 'demo.md')
  const original = readFileSync(file, 'utf8')
  assert.match(original, /# Demo/)
  assert.deepEqual(syncPages(dir, pages, true), [])
  pages.set('demo.md', '# Changed\n')
  assert.deepEqual(syncPages(dir, pages, true), ['stale demo.md'])
  assert.equal(readFileSync(file, 'utf8'), original)
  syncPages(dir, pages, false)
  assert.deepEqual(syncPages(dir, pages, true), [])
  const notes = join(dir, 'notes.md')
  writeFileSync(notes, 'Private notes')
  pages.clear()
  assert.deepEqual(syncPages(dir, pages, true), ['orphaned demo.md'])
  assert.match(readFileSync(file, 'utf8'), /# Changed/)
  syncPages(dir, pages, false)
  assert.deepEqual(readdirSync(dir), ['notes.md'])
  pages.set('notes.md', '# Demo\n')
  assert.throws(() => syncPages(dir, pages, false), /notes.md/)
  assert.equal(readFileSync(notes, 'utf8'), 'Private notes')
})

test('treats pictures like pages, and leaves pictures from elsewhere alone', (t) => {
  const dir = mkdtempSync(join(tmpdir(), 'openwizard-pictures-'))
  t.after(() => rmSync(dir, { recursive: true, force: true }))
  const files = new Map([['demo.svg', '<svg/>\n']])
  writeFileSync(join(dir, 'logo.svg'), '<svg id="logo"/>')
  writeFileSync(join(dir, 'photo.png'), 'png')
  assert.deepEqual(syncPages(dir, files, true), ['missing demo.svg'])
  syncPages(dir, files, false)
  // The marker is a comment, so the file is still a valid picture.
  assert.match(readFileSync(join(dir, 'demo.svg'), 'utf8'), /^<!-- Generated .*-->\n<svg\/>\n$/)
  assert.deepEqual(syncPages(dir, files, true), [])
  files.set('demo.svg', '<svg id="new"/>\n')
  assert.deepEqual(syncPages(dir, files, true), ['stale demo.svg'])
  assert.throws(() => syncPages(dir, new Map([['logo.svg', '<svg/>']]), false), /logo.svg/)
  files.clear()
  assert.deepEqual(syncPages(dir, files, false), ['orphaned demo.svg'])
  assert.deepEqual(readdirSync(dir).sort(), ['logo.svg', 'photo.png'])
})

const demo = {
  wizard: { name: 'basket', deps: {} },
  slug: 'cart',
  source: 'examples/24-shop/src/basket.ts',
  name: 'basket',
  graph: {
    name: 'Cart',
    description: 'Collects a payment | issues a receipt.',
    nodes: [{ id: 'bill', kind: 'view' }],
    warnings: [{ code: 'MULTIPLE_SINKS' }],
  },
  plan: { cases: [{ title: 'Pay' }], limited: false, notes: [] },
}
const fixture = {
  wizard: demo.wizard,
  title: 'Card declined',
  module: 'shop.cases.ts',
  index: 0,
}

test('pairs fixtures with a specific export and rejects stale or ambiguous test names', () => {
  const [flow, other] = attachFixtures(
    [demo, { ...demo, wizard: { name: 'basket' }, name: 'other' }],
    [fixture],
  )
  assert.deepEqual(flow.fixtures, [{ module: fixture.module, title: fixture.title, index: 0 }])
  assert.deepEqual(other.fixtures, [])
  assert.throws(
    () => attachFixtures([{ ...demo, wizard: { name: 'basket' } }], [fixture]),
    /basket/,
  )
  assert.throws(() => attachFixtures([demo], [fixture, fixture]), /Card declined/)
})

test('lists a workflow by what it does, what it shows and how often it is tested', () => {
  const index = flowIndex(attachFixtures([demo], [fixture]))
  // The picture has no title of its own, so the text above it says which workflow it shows.
  assert.ok(
    index.includes('This is [cart](./cart.md).\n\n[<img src="./cart.svg" alt="Map of Cart"'),
  )
  assert.ok(
    index.includes(
      '| **[cart](./cart.md)** | Collects a payment \\| issues a receipt. | forms | 1 |',
    ),
  )
  assert.ok(!index.includes('Reference systems'))
})

const markdown = [
  '# Cart',
  '## How to call it',
  'Pass context to `wizard.create`, then `await run.start()`.',
  '### Forms',
  '## Warnings',
  '<details>',
].join('\n\n')

test('puts the call example and the tests before the detail', () => {
  const [flow] = attachFixtures([demo], [fixture])
  const page = flowPage(flow, markdown)
  assert.deepEqual(page.match(/^(?:#.*|<details>|```ts)$/gm), [
    '# Cart',
    '## How to call it',
    '```ts',
    '### Forms',
    '## Tests',
    '## Warnings',
    '<details>',
  ])
  assert.ok(!page.includes('Pass context to'))
  assert.ok(page.includes('basket.create(input, { deps })'))
  assert.ok(page.includes("import { basket } from './basket'"))
  assert.ok(page.includes('run.dispose()'))
  assert.ok(page.includes('../../examples/24-shop/src/basket.ts'))
  assert.ok(page.includes('- 1 case in [shop.cases.ts](../../e2e/fixtures/shop.cases.ts) runs'))
  assert.ok(page.includes('- 1 route through the map covers every declared choice'))
  assert.ok(page.includes('pnpm test:e2e --grep "@cart "'))
  assert.throws(() => flowPage(flow, '# Cart'), /cart/)
})

test('shows a single call for a workflow that never waits, and says when it has no cases', () => {
  const [flow] = attachFixtures([demo], [])
  const page = flowPage({ ...flow, graph: { nodes: [{ id: 'bill', kind: 'step' }] } }, markdown)
  assert.ok(page.includes('basket.run(input, { deps })'))
  assert.ok(!page.includes('run.dispose()'))
  assert.ok(page.includes('No case runs this wizard yet.'))
})

test('rejects a missing or invalid integration snippet before publication', () => {
  const flow = { slug: 'sample', source: 'examples/demo/hello.ts' }
  const check = (content) => checkExamples([flow], new Map([['sample.md', content]]))
  assert.throws(() => check('## Integration'), /sample.md/)
  assert.throws(() => check('```ts\nconst id: number = "oops"\n```'), /sample.md.*number/)
})
