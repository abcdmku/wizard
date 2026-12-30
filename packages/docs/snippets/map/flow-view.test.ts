import { inspect } from '@openwizard/core/inspect'
import { expect, it } from 'vitest'
import { checkout } from '../../../../examples/09-mermaid/src/checkout'
import { linksOf } from '../../src/components/flows/step-facts'
import { findSteps } from '../../src/components/map/flow-view'
import { stopKey } from '../../src/components/map/run-stops'

const graph = inspect(checkout)
const step = (id: string) => {
  const found = graph.nodes.find((node) => node.id === id)
  if (!found) throw new Error(id)
  return found
}

it('finds steps by title, event, purpose and rule, also inside a child wizard', () => {
  expect(findSteps(graph, 'await payment')).toEqual([stopKey([], 'awaitPayment')])
  expect(findSteps(graph, 'payment.captured')).toEqual([stopKey([], 'awaitPayment')])
  expect(findSteps(graph, 'create a label')).toEqual([stopKey(['fulfil'], 'label')])
  expect(findSteps(graph, 'times out')).toEqual([stopKey([], 'awaitPayment')])
  expect(findSteps(graph, '  ')).toEqual([])
})

it('says why a run moves from one step to the next', () => {
  const reasons = (id: string, side: 'before' | 'after') =>
    linksOf(graph, step(id), side).map((link) => `${link.id}: ${link.reason}`)
  expect(reasons('awaitPayment', 'after')).toEqual([
    'expired: On timeout',
    'route: Even if skipped',
  ])
  expect(reasons('route', 'after')).toEqual(['fulfil: If picked', 'declined: If picked'])
  expect(reasons('shipping', 'before')).toEqual([])
})
