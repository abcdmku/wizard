import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { boundary } from '../../src/authoring/boundary'
import { inspect, type Manifest, toMarkdown, toMermaid } from '../../src/inspect'
import { defineWizard } from '../../src/wizard/define-wizard'

describe('toMermaid', () => {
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
      context: z.object({ cartId: z.string(), paymentId: z.string().optional() }),
      events: { 'payment.captured': z.object({ paymentId: z.string() }) },
    },
    ({ step, view, child, steps }) => {
      const reserve = step({
        run: async () => ({ reservationId: 'r' }),
        next: ['awaitPayment', 'audit'],
        retry: { retries: 3 },
        compensate: () => {},
      })
      const audit = step({ run: async () => 1, next: 'route', when: () => true, timeout: '30s' })
      return steps(
        {
          shipping: view({
            label: 'Shipping address',
            input: z.object({ address: z.string() }),
            next: 'reserve',
          }),
          reserve,
          audit,
          awaitPayment: step({
            waitFor: {
              'payment.captured': ({ payload, update }) => update({ paymentId: payload.paymentId }),
            },
            timeout: { after: '15m', next: 'expired' },
            next: 'route',
          }),
          route: step({
            needs: { reserve, audit: { optional: audit } },
            next: ({ context }) => (context.paymentId ? 'fulfil' : 'declined'),
            targets: ['fulfil', 'declined'],
          }),
          fulfil: child(fulfilment, {
            context: ({ context }) => ({ orderId: context.cartId }),
            next: 'receipt',
          }),
          receipt: step({ next: null }),
          declined: step({ next: null }),
          expired: step({ next: null }),
        },
        { start: 'shipping' },
      )
    },
  )

  it('uses a single rounded step shape, quiet connectors and no synthetic start', () => {
    const diagram = toMermaid(inspect(checkout))
    expect(diagram).toContain('accTitle: checkout')
    expect(diagram).toContain('flowchart TD')
    expect(diagram).toContain('linkStyle default stroke:#')
    expect(diagram).toContain('style n_fulfil___child fill:#')
    expect(diagram).toContain('classDef entry fill:#fff,stroke:#18181b')
    expect(diagram).toMatch(/classDef default .*color:#18181b/)
    expect(diagram).not.toContain('n__start')
    expect(diagram).toContain('n_shipping("Shipping address"):::entry')
    expect(diagram).toContain('n_reserve("Reserve")')
    expect(diagram).toContain('n_audit("Audit")')
    expect(diagram).toContain('n_awaitPayment("Await payment")')
    expect(diagram).toContain('n_route("Route")')
    expect(diagram).toContain('n_fulfil("Fulfil")')
    expect(diagram).toContain('n_receipt("Receipt"):::finish')
    expect(diagram).not.toContain('<br/>')
    expect(diagram.match(/^ +n_\w+\("/gm)).toHaveLength(inspect(checkout).nodes.length)
    expect(diagram).toContain('n_audit --> n_route')
    expect(diagram).toContain('n_reserve --> n_route')
    expect(diagram).toContain('n_route -.-> n_fulfil')
    expect(diagram).toContain('n_route -.-> n_declined')
    expect(diagram).toContain('n_awaitPayment -.->|"timeout 15m"| n_expired')
    expect(diagram).toContain('subgraph n_fulfil___child ["fulfilment"]')
    expect(diagram).toContain('n_fulfil__label --> n_fulfil__done')
    expect(diagram).toContain('n_fulfil -.->|"child"| n_fulfil___child')
  })

  it('draws identical all-to-all waits as one loop with every event and possible next step', () => {
    const states = ['lobby', 'waitingRoom', 'playing', 'gameOver']
    const graph: Manifest = {
      name: 'game',
      version: 1,
      fingerprint: '',
      warnings: [],
      schemas: { events: {} },
      nodes: states.map((id) => ({
        id,
        path: [],
        kind: 'step',
        hooks: ['next'],
        waitsFor: ['tick', 'chat & play'],
        targets: states,
        dynamicNext: true,
      })),
      edges: [
        { kind: 'start', from: null, to: 'lobby', path: [] },
        ...states.flatMap((from) =>
          states.map((to) => ({ kind: 'route' as const, from, to, path: [] })),
        ),
      ],
    }
    const loop = toMermaid(graph)
    expect(loop).toContain('Start at Lobby')
    expect(loop).toContain('Any step, including the current one')
    for (const state of ['Lobby', 'Waiting room', 'Playing', 'Game over'])
      expect(loop).toContain(state)
    expect(loop.match(/tick<br\/>chat #38; play/g)).toHaveLength(1)
    expect(loop.match(/-+\.?-*>/g)).toHaveLength(3)
    // Never hide distinct event handlers or a missing transition behind this summary.
    const [first, ...rest] = graph.nodes
    if (!first) throw new Error('Missing start')
    expect(toMermaid({ ...graph, nodes: [{ ...first, waitsFor: ['other'] }, ...rest] })).toContain(
      'n_lobby -.-> n_playing',
    )
    expect(toMermaid({ ...graph, edges: graph.edges.slice(0, -1) })).toContain(
      'n_lobby -.-> n_playing',
    )
  })

  it('keeps data aliases in the step table and makes sanitised ids unique', () => {
    const weird = defineWizard(
      { name: 'weird', context: boundary.trusted<{}>() },
      ({ step, view, steps }) => {
        const dashed = step({ run: async () => 1, next: ['end', 'a_b'] })
        const underscored = step({ run: async () => 1, timeout: '2500ms', next: 'end' })
        return steps(
          {
            'a-b': dashed,
            a_b: underscored,
            '1st': step({
              run: async () => 1,
              needs: { first: { any: [dashed, underscored] } },
              next: 'say "hi"',
            }),
            'say "hi"': view({ input: boundary.trusted<{}>(), next: 'end' }),
            end: step({ next: null }),
          },
          { start: 'a-b' },
        )
      },
    )
    const diagram = toMermaid(inspect(weird))
    expect(diagram).toContain('a_b("A-b")')
    expect(diagram).toContain('a_b_2("A_b")')
    expect(diagram).toContain('n_1st("1st")')
    expect(diagram).toContain('say__hi_("Say #34;hi#34;")')
    expect(diagram).toContain('n_end("End")')
    expect(diagram).toContain('a_b --> n_1st')
    expect(diagram).toContain('a_b_2 --> n_1st')
    expect(diagram).toContain('n_say__hi_ --> n_end')
    expect(diagram).not.toContain('first (any)')
    expect(toMarkdown(inspect(weird))).toContain('`needs.first` is the first of `a-b`, `a_b`')
  })

  it('avoids Mermaid click syntax and inherited keys in its layout tables', () => {
    const ids = [
      'call',
      'href',
      'interpolate',
      '_parent',
      '_self',
      '_top',
      '_blank',
      'constructor',
      'toString',
      '__proto__',
    ]
    const graph = inspect(checkout)
    const diagram = toMermaid({
      ...graph,
      nodes: ids.map((id) => ({ id, path: [], kind: 'step', hooks: [] })),
      edges: ids.map((to) => ({ from: null, kind: 'start', to, path: [] })),
    })
    const targets = Array.from(diagram.matchAll(/^ +(\w+)\("/gm), (match) => match[1])
    expect(new Set(targets).size).toBe(ids.length)
    for (const id of ids) expect(targets).not.toContain(id)
  })

  it('entity-escapes labels and subgraph titles: line breaks become spaces, & < > # ; [ ] become entities', () => {
    const childWizard = defineWizard(
      { name: 'inner', context: boundary.trusted<{}>() },
      ({ step, steps }) => steps({ 'a & b': step({ next: null }) }),
    )
    const hostile = defineWizard(
      { name: 'ho"stile', context: boundary.trusted<{}>() },
      ({ step, view, child, steps }) =>
        steps(
          {
            'line\r\nbreak\n<b>': view({ input: boundary.trusted<{}>(), next: 'sub[0]; #1' }),
            'sub[0]; #1': child(childWizard, { context: () => ({}), next: 'end' }),
            end: step({ next: null }),
          },
          { start: 'line\r\nbreak\n<b>' },
        ),
    )
    const diagram = toMermaid(inspect(hostile))
    expect(diagram).toContain('accTitle: ho"stile')
    expect(diagram).toContain('line__break__b_("Line break #60;b#62;")')
    expect(diagram).toContain('sub_0____1("Sub#91;0#93;#59; #35;1")')
    expect(diagram).toContain('subgraph n_sub_0____1___child ["inner"]')
    expect(diagram).toContain('sub_0____1__a___b("A #38; b")')
    expect(diagram).toContain('sub_0____1 -.->|"child"| n_sub_0____1___child')
  })
})
