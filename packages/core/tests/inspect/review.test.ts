import { expect, it, vi } from 'vitest'
import { z } from 'zod'
import { inspect, toMarkdown, toMermaid } from '../../src/inspect'
import { defineWizard } from '../../src/wizard/define-wizard'

it('lists a transition and its required data once even when there are several aliases', () => {
  const graph = inspect(
    defineWizard({ name: 'import', context: z.object({}) }, ({ step, steps }) => {
      const fetch = step({ run: () => 1, next: 'save' })
      const save = step({ needs: { fetch, copy: fetch }, run: () => true })
      return steps({ fetch, save })
    }),
  )
  const page = toMarkdown(graph)
  expect(page).toContain('| `fetch` | The run starts |')
  expect(page).toContain('| `save` | After `fetch` |')
  expect(page).toContain('`needs.copy` is `fetch`')
})

it('shows operational changes even when the structure fingerprint stays the same', () => {
  const run = vi.fn(() => 1)
  const make = (factor: number) =>
    defineWizard(
      {
        name: 'charge',
        context: z.object({}),
        autoRun: 'manual',
        concurrency: 2,
        onFailure: 'compensate',
        retry: { retries: 3, backoff: 'exponential', factor, maxBackoffMs: 5000, jitter: 0.25 },
      },
      ({ step, steps }) => steps({ pay: step({ run, idempotencyKey: true }) }),
    )
  const graph = inspect(make(3))
  const before = inspect(make(2))
  expect(graph.fingerprint).toBe(before.fingerprint)
  const page = toMarkdown(graph)
  expect(page).not.toBe(toMarkdown(before))
  expect(page).toContain('- Policies: `autoRun` manual, `concurrency` 2, `onFailure` compensate')
  expect(page).toContain('factor 3')
  expect(page).toContain('cap 5s')
  expect(page).toContain('jitter 0.25')
  expect(page).toContain('idempotency key')
  expect(run).not.toHaveBeenCalled()
})

it('keeps same-named child steps, context, events and warnings in their own scope', () => {
  const inner = defineWizard(
    {
      name: 'inner',
      description: 'Reviews a request.',
      context: z.object({ reviewer: z.string() }),
      events: { reply: z.object({ by: z.string() }) },
    },
    ({ step, steps }) =>
      steps({
        wait: step({ waitFor: { reply: () => {} } }),
        lost: step({ next: null }),
      }),
  )
  const outer = defineWizard(
    {
      name: 'outer',
      context: z.object({}),
      events: { reply: z.object({ request: z.string() }) },
      on: { reply: () => {} },
    },
    ({ step, child, steps }) =>
      steps({
        wait: step({ waitFor: { reply: () => {} }, next: 'review' }),
        review: child(inner, { context: () => ({ reviewer: 'r' }) }),
      }),
  )
  const graph = inspect(outer)
  const page = toMarkdown(JSON.parse(JSON.stringify(graph)))
  expect(page).toBe(toMarkdown(graph))
  expect(page).toContain('Reviews a request.')
  expect(page).toContain('| `reviewer` | `string` |')
  expect(page).toContain('| `reply` | `wait`, the wizard | `{ request: string }` |')
  expect(page).toContain('| `reply` | `review / wait` | `{ by: string }` |')
  expect(page).toContain('- `MULTIPLE_SINKS` at `review`: ')
  expect(page).toContain('- `UNREACHABLE` at `review / lost`: ')
  expect(page).toContain('| `lost` | Never, because nothing leads here |')
  expect(page).toContain(`\n${toMermaid(graph)}\n`)
})

it('keeps schema tables intact when field names contain special characters', () => {
  const wizard = defineWizard(
    {
      name: 'special',
      context: z.object({ 'a|b': z.enum(['a', 'b']), 'tick`name': z.string() }),
    },
    ({ step, steps }) => steps({ $start: step({ run: () => true }) }),
  )
  const page = toMarkdown(inspect(wizard))
  expect(page).toContain('| `a\\|b` | `"a" \\| "b"` |')
  expect(page).toContain('| `` tick`name `` |')
  expect(page).toContain(`\n${toMermaid(inspect(wizard))}\n`)
})

it('visits edges a bounded number of times while writing a whole page', () => {
  const graph = inspect(
    defineWizard({ name: 'wide', context: z.object({}) }, ({ step, steps }) => {
      const seed = step({ run: () => 1 })
      return steps({
        seed,
        ...Object.fromEntries(
          Array.from({ length: 80 }, (_, i) => [
            `task${i}`,
            step({ needs: { seed }, run: () => i }),
          ]),
        ),
      })
    }),
  )
  let visits = 0
  const edges = graph.edges.map((edge) => ({
    ...edge,
    get from() {
      visits++
      return edge.from
    },
  }))
  expect(toMarkdown({ ...graph, edges })).toContain('task79')
  expect(visits).toBeLessThan(20 * edges.length)
})
