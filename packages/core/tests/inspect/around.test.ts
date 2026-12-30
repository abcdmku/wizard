import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { inspect, type Manifest, stepsAround, toFlowMap, toSVG } from '../../src/inspect'
import { defineWizard } from '../../src/wizard/define-wizard'

const parcel = defineWizard({ name: 'parcel', context: z.object({}) }, ({ step, steps }) =>
  steps({ label: step({ run: () => 1, next: 'hand' }), hand: step({ run: () => 2 }) }),
)

const order = inspect(
  defineWizard({ name: 'order', context: z.object({}) }, ({ step, child, steps }) =>
    steps(
      {
        check: step({ targets: ['ship', 'refuse'], next: () => 'ship' as const }),
        ship: child(parcel, { context: () => ({}), next: 'thank' }),
        thank: step({ run: () => 3 }),
        refuse: step({ run: () => 4 }),
      },
      { start: 'check' },
    ),
  ),
)

function around(graph: Manifest, id: string, path: readonly string[] = []) {
  const step = graph.nodes.find((node) => node.id === id && node.path.join() === path.join())
  if (!step) throw new Error(`No step ${id}`)
  const names = (steps: ReadonlySet<Manifest['nodes'][number]>) =>
    [...steps].map((node) => [...node.path, node.id].join('/')).sort()
  const { before, after } = stepsAround(graph, step)
  return { before: names(before), after: names(after) }
}

describe('stepsAround', () => {
  it('lists every step that can lead to a step and every step that can follow it', () => {
    expect(around(order, 'check')).toEqual({
      before: [],
      after: ['refuse', 'ship', 'ship/hand', 'ship/label', 'thank'],
    })
    expect(around(order, 'thank')).toEqual({
      before: ['check', 'ship', 'ship/hand', 'ship/label'],
      after: [],
    })
    expect(around(order, 'refuse')).toEqual({ before: ['check'], after: [] })
  })

  it('follows a child wizard out into its parent', () => {
    expect(around(order, 'hand', ['ship'])).toEqual({
      before: ['check', 'ship', 'ship/label'],
      after: ['thank'],
    })
  })

  it('puts the steps of a loop on both sides and never lists the step itself', () => {
    const loop: Manifest = {
      ...order,
      nodes: ['a', 'b'].map((id) => ({ id, path: [], kind: 'step', hooks: [] })),
      edges: [
        { from: 'a', to: 'b', kind: 'next', path: [] },
        { from: 'b', to: 'a', kind: 'route', path: [] },
      ],
    }
    expect(around(loop, 'a')).toEqual({ before: ['b'], after: ['b'] })
  })
})

describe('a collapsed child', () => {
  it('leaves its rows out of the map and says how many there are', () => {
    const map = toFlowMap(order, { row: 10, collapsed: [['ship']] })
    expect(map.stops.map(({ step }) => step.id)).toEqual(['check', 'ship', 'thank', 'refuse'])
    expect(map.stops[1]).toMatchObject({ hidden: 2 })
    expect(map).toMatchObject({ height: 40, children: [] })
    expect(toFlowMap(order).stops[1]).not.toHaveProperty('hidden')
  })
})

describe('toSVG options', () => {
  it('draws one theme, a chosen width, and no more text than asked for', () => {
    expect(toSVG(order)).toContain('prefers-color-scheme')
    expect(toSVG(order, { theme: 'dark' })).not.toContain('prefers-color-scheme')
    expect(toSVG(order, { width: 640 })).toContain('viewBox="0 0 640 ')
    const plain = toSVG(order, { heading: false, descriptions: false, collapsed: [['ship']] })
    const texts = [...plain.matchAll(/<text[^>]*>([^<]*)</g)].map((match) => match[1])
    expect(texts).toEqual(['Check', 'Ship', 'Runs parcel, 2 steps', 'Thank', 'Refuse'])
  })
})
