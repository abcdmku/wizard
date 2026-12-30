import { inspect, toMermaid } from '@openwizard/core/inspect'
import { describe, expect, it } from 'vitest'
import { checkout } from './checkout'

describe('09 mermaid: toMermaid(inspect(wizard))', () => {
  it('renders uniform rounded steps, entry, join, the timeout, the event, a dynamic target and the child subgraph', () => {
    const graph = inspect(checkout)
    expect(graph.warnings.map((warning) => warning.code)).toEqual(['MULTIPLE_SINKS'])
    const diagram = toMermaid(graph)
    for (const part of [
      'accTitle: checkout',
      'n_shipping("Shipping"):::entry',
      'n_reserve("Reserve")',
      'n_reserve --> n_audit',
      'n_route -.-> n_fulfil',
      'n_route -.-> n_declined',
      'n_awaitPayment --> n_route',
      'n_awaitPayment -.->|"timeout 15m"| n_expired',
      'n_awaitPayment("Await payment")',
      'subgraph n_fulfil___child',
      'n_fulfil -.->|"child"| n_fulfil___child',
    ])
      expect(diagram).toContain(part)
    // Same graph in, same text out, so it is safe to commit next to the wizard (docs, PR diffs).
    expect(toMermaid(inspect(checkout))).toBe(toMermaid(graph))
  })
})
