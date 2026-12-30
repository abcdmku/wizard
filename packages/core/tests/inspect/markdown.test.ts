import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { inspect, toMarkdown, toMermaid } from '../../src/inspect'
import { defineWizard } from '../../src/wizard/define-wizard'

describe('toMarkdown', () => {
  const fulfilment = defineWizard(
    { name: 'fulfilment', context: z.object({ orderId: z.string() }) },
    ({ step, steps }) =>
      steps({
        label: step({ run: async () => ({ trackingId: 'x' }), next: 'done' }),
        done: step({ next: null }),
      }),
  )
  const checkout = defineWizard(
    {
      name: 'checkout',
      description: 'Takes a cart from a shipping address to a shipped order.',
      context: z.object({
        cartId: z.string().describe('The cart being bought'),
        paymentId: z.string().optional(),
      }),
      events: { 'payment.captured': z.object({ paymentId: z.string() }) },
    },
    ({ step, view, child, steps }) => {
      const shipping = view({
        label: 'Shipping address',
        input: z.object({ address: z.string(), express: z.boolean().optional() }),
        next: 'reserve',
      })
      const reserve = step({
        description: 'Holds stock for the cart.',
        run: async () => ({ reservationId: 'r' }),
        output: z.object({ reservationId: z.string() }),
        retry: { retries: 3, backoff: 'exponential' },
        timeout: '30s',
        compensate: () => {},
        next: 'awaitPayment',
      })
      const awaitPayment = step({
        waitFor: { 'payment.captured': ({ payload }) => ({ done: payload }) },
        timeout: { after: '15m', next: 'expired' },
      })
      const fulfil = child(fulfilment, {
        needs: { reserve, payment: { optional: awaitPayment } },
        when: ({ needs }) => needs.payment !== undefined,
        context: ({ context }) => ({ orderId: context.cartId }),
      })
      const expired = step({ sleep: '1h' })
      return steps({ shipping, reserve, awaitPayment, fulfil, expired }, { start: 'shipping' })
    },
  )

  it('opens with the purpose, the diagram and what each step does', () => {
    const graph = inspect(checkout)
    expect(toMarkdown(graph).split('## How to call it')[0]).toBe(
      [
        '# checkout',
        '',
        'Takes a cart from a shipping address to a shipped order.',
        '',
        '```mermaid',
        toMermaid(graph),
        '```',
        '',
        '| Step | What happens |',
        '| --- | --- |',
        '| `shipping` | Form. Shipping address |',
        '| `reserve` | Retries 3 times, times out after 30s, can be undone. Holds stock for the cart. |',
        '| `awaitPayment` | Waits for payment.captured, times out after 15m |',
        '| `fulfil` | Runs fulfilment, may skip |',
        '| `expired` | Sleeps 1h |',
        '| `fulfil / label` | Label |',
        '| `fulfil / done` | Done |',
        '',
        '',
      ].join('\n'),
    )
  })

  it('shows an image in place of the diagram and the table that explains it', () => {
    const graph = inspect(checkout)
    const page = toMarkdown(graph, { image: './checkout.svg' })
    expect(page).toContain('\n![Map of checkout](./checkout.svg)\n\n## How to call it\n')
    expect(page).not.toContain('mermaid')
    expect(page).not.toContain('What happens')
    // Everything after the picture is the same page.
    const rest = (text: string) => text.slice(text.indexOf('## How to call it'))
    expect(rest(page)).toBe(rest(toMarkdown(graph)))
  })

  it('uses readable step names in place of boilerplate and preserves nested payload types', () => {
    const workflow = defineWizard(
      {
        name: 'delivery',
        context: z.object({}),
        events: {
          ready: z.object({
            items: z.array(z.object({ id: z.string(), size: z.number().optional() })),
          }),
        },
      },
      ({ step, steps }) =>
        steps({ requestPayment: step({ run: () => true }), pay: step({ run: () => true }) }),
    )
    const page = toMarkdown(inspect(workflow))
    expect(page).toContain('| `requestPayment` | Request payment |')
    expect(page).toContain('`{ items: { id: string, size?: number }[] }`')
    expect(page).not.toContain('### Context')
  })

  it('puts form fields and event payloads next to their methods before implementation details', () => {
    const page = toMarkdown(inspect(checkout))
    const [guide = '', details = ''] = page.split('<details>')
    expect(guide).toContain('wizard.create')
    expect(guide).toContain('await run.start()')
    expect(guide).toContain('| `cartId` | `string` | The cart being bought |')
    expect(guide).toContain('| `paymentId?` | `string` |  |')
    expect(guide).toContain('await run.setInput(step, draft)')
    expect(guide).toContain('await run.next()')
    expect(guide).toContain('| `shipping` | `address` | `string` |')
    expect(guide).toContain('| `shipping` | `express?` | `boolean` |')
    expect(guide).toContain('await run.send(event, payload)')
    expect(guide).toContain('| `payment.captured` | `awaitPayment` | `{ paymentId: string }` |')
    expect(guide).toContain('## Warnings')
    expect(guide).toContain('provide an output selector for a stable result')
    expect(guide).not.toContain('fingerprint')
    expect(details).toContain('- Version 1, fingerprint `81d4b1f4533f8427`')
    expect(details).toContain('- Result: the last of `fulfil`, `expired` to finish')
    expect(details).toContain(
      '- Policies: `autoRun` ready, `concurrency` unlimited, `onFailure` halt',
    )
    expect(details).toContain('- Early events: kept for 5m')
    expect(details).toContain(
      '| `reserve` | After `shipping` | `run`, `compensate` | Retries 3 times<br>Times out after 30s<br>Backoff exponential from 200ms, factor 2, cap 30s |',
    )
    expect(details).toContain(
      '| `fulfil` | After `reserve`<br>`awaitPayment` finishes or is skipped |',
    )
    expect(details).toContain('| `expired` | When `awaitPayment` times out after 15m |')
    expect(details).toContain('`needs.payment` is `awaitPayment` or `undefined`')
    expect(details).toContain('**Output of `reserve`**')
    expect(details).toContain('| `reservationId` | `string` |')
    expect(details).toContain('### Child `fulfilment` at `fulfil`')
    expect(details).toContain('| `orderId` | `string` |')
    expect(page.match(/`address`/g)).toHaveLength(1)
    expect(page.match(/<details>/g)).toHaveLength(1)
    expect(page.match(/<\/details>/g)).toHaveLength(1)
  })

  it('keeps dense repeated routes and loop warnings out of the way without dropping them', () => {
    const routes = defineWizard({ name: 'routes', context: z.object({}) }, ({ step, steps }) =>
      steps({
        first: step({ targets: ['first', 'second'], next: () => 'second' }),
        second: step({ targets: ['first', 'second'], next: () => 'first' }),
      }),
    )
    const [guide = '', details = ''] = toMarkdown(inspect(routes)).split('<details>')
    expect(guide).toContain('- `NO_SINKS`: ')
    expect(guide).toContain('- `NAV_CYCLE`: 3 loops need a condition or an event that ends them.')
    expect(guide).not.toContain('first -> second')
    expect(details).toContain('| `second` | Chosen by any step |')
    expect(details).toContain('- Result: none, because no step ends the run')
    expect(details.split('**Loops**')[1]?.match(/^- `.* -> .*`$/gm)).toHaveLength(3)
    expect(details).not.toContain('allowed')
  })

  it('keeps labels, text and code spans on one line and out of the page markup', () => {
    const graph = inspect(
      defineWizard(
        {
          name: 'heading\n## extra',
          description: 'unsafe </details>\n\n# title',
          context: z.object({ password: z.string().describe('<script>') }),
        },
        ({ step, steps }) =>
          steps({
            'offer|sale': step({ description: 'Use a | b.\n</details>', run: () => 0 }),
          }),
      ),
    )
    const page = toMarkdown(graph)
    expect(page).not.toContain('\n## extra')
    expect(page).not.toContain('\n# title')
    expect(page).not.toContain('<script>')
    expect(page).toContain('\\<script\\>')
    expect(page).toContain('unsafe \\</details\\> # title')
    expect(page).toContain('| `offer\\|sale` | Use a \\| b.')
    expect(page.match(/^<\/details>$/gm)).toHaveLength(1)
  })

  it('says that a routed step starts from its router and is only held by its needs', () => {
    const dispatch = defineWizard(
      { name: 'dispatch', context: z.object({ urgent: z.boolean() }), output: () => 'sent' },
      ({ step, steps }) => {
        const audit = step({ run: () => 'clean' })
        const route = step({
          targets: ['ship', 'hold'],
          next: ({ context }) => (context.urgent ? 'ship' : 'hold'),
        })
        const ship = step({ needs: { audit }, run: ({ needs }) => needs.audit })
        const hold = step({ run: () => 'held' })
        const report = step({ needs: { audit }, run: ({ needs }) => needs.audit })
        return steps({ audit, route, ship, hold, report }, { start: ['audit', 'route'] })
      },
    )
    const page = toMarkdown(inspect(dispatch))
    expect(page).toContain('- Result: the `output` hook')
    expect(page).toContain('| `ship` | Chosen by `route`<br>After `audit` |')
    expect(page).toContain('| `report` | After `audit` |')
  })
})
