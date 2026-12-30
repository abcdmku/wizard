import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import {
  type FlowMap,
  inspect,
  type Manifest,
  type ManifestEdge,
  toFlowMap,
} from '../../src/inspect'
import { defineWizard } from '../../src/wizard/define-wizard'

type Edge = readonly [from: string, to: string, kind?: ManifestEdge['kind']]

/** A manifest with nothing but a shape. The first step starts the run. */
function shape(ids: readonly string[], edges: readonly Edge[]): Manifest {
  return {
    name: 'shape',
    version: 1,
    fingerprint: '',
    warnings: [],
    schemas: { events: {} },
    nodes: ids.map((id, i) => ({
      id,
      path: [],
      kind: 'step',
      hooks: [],
      ...(i ? {} : { start: true }),
    })),
    edges: edges.map(([from, to, kind = 'next']) => ({ from, to, kind, path: [] })),
  }
}

const numbered = (count: number) => Array.from({ length: count }, (_, i) => `s${i}`)
const rows = (map: FlowMap) => map.stops.map((stop) => stop.step.id)
const lanes = (map: FlowMap) =>
  Object.fromEntries(map.stops.map((stop) => [stop.step.id, stop.lane]))
const drawn = (map: FlowMap) =>
  map.tracks.map(({ from, to, choice, loop }) =>
    [from, loop ? 'loops to' : choice ? 'may go to' : 'goes to', to].join(' '),
  )

describe('toFlowMap', () => {
  it('draws a chain as one straight line, down or across', () => {
    const graph = shape(
      ['a', 'b', 'c'],
      [
        ['a', 'b'],
        ['b', 'c'],
      ],
    )
    const map = toFlowMap(graph, { row: 60, lane: 20 })
    expect(map).toMatchObject({ lanes: 1, width: 20, height: 180, children: [] })
    expect(map.stops.map(({ x, y }) => [x, y])).toEqual([
      [10, 30],
      [10, 90],
      [10, 150],
    ])
    expect(map.tracks.map((track) => track.d)).toEqual(['M10 30L10 90', 'M10 90L10 150'])

    const across = toFlowMap(graph, { row: 60, lane: 20, direction: 'across' })
    expect(across).toMatchObject({ width: 180, height: 20 })
    expect(across.tracks[0]?.d).toBe('M30 10L90 10')
  })

  it('opens a branch to the side, finishes it, and joins it to the main line again', () => {
    const map = toFlowMap(
      shape(
        ['start', 'slow', 'fast', 'join'],
        [
          ['start', 'slow'],
          ['start', 'fast'],
          ['slow', 'join', 'needs'],
          ['fast', 'join', 'needs'],
        ],
      ),
    )
    expect(rows(map)).toEqual(['start', 'slow', 'fast', 'join'])
    expect(lanes(map)).toEqual({ start: 0, slow: 0, fast: 1, join: 0 })
    expect(drawn(map)).toEqual([
      'start goes to slow',
      'start goes to fast',
      'slow goes to join',
      'fast goes to join',
    ])
  })

  it('leaves out a dependency that a longer route already implies, and keeps it in the step', () => {
    const map = toFlowMap(
      inspect(
        defineWizard({ name: 'pay', context: z.object({}) }, ({ step, steps }) => {
          const request = step({ run: () => 1 })
          const check = step({ needs: { request }, run: () => 2 })
          const pay = step({ needs: { request, check }, run: () => 3 })
          return steps({ request, check, pay })
        }),
      ),
    )
    expect(drawn(map)).toEqual(['request goes to check', 'check goes to pay'])
    expect(map.stops[2]?.step.needs).toHaveProperty('request')
  })

  it('keeps a direct line when the longer route may not run', () => {
    const map = toFlowMap(
      shape(
        ['a', 'maybe', 'end'],
        [
          ['a', 'maybe', 'route'],
          ['maybe', 'end'],
          ['a', 'end', 'needs'],
        ],
      ),
    )
    expect(drawn(map)).toContain('a goes to end')
  })

  it('draws every target of a router, including one that also reads the output of the router', () => {
    const map = toFlowMap(
      inspect(
        defineWizard({ name: 'triage', context: z.object({}) }, ({ step, steps }) => {
          const score = step({ run: () => 1 })
          const pick = step({
            needs: { score },
            run: () => 'low',
            targets: ['low', 'high', 'log'],
            next: () => 'low' as const,
          })
          const low = step({ needs: { pick }, run: () => 1, next: 'log' })
          const high = step({ needs: { score, pick }, run: () => 2, next: 'log' })
          const log = step({ needs: { pick }, run: () => 3 })
          return steps({ score, pick, low, high, log })
        }),
      ),
    )
    expect(
      drawn(map)
        .filter((line) => line.startsWith('pick'))
        .sort(),
    ).toEqual(['pick may go to high', 'pick may go to log', 'pick may go to low'])
    expect(drawn(map)).not.toContain('score goes to high')
  })

  it('sends a timeout to the side and leaves the main line alone', () => {
    const map = toFlowMap(
      inspect(
        defineWizard(
          { name: 'wait', context: z.object({}), events: { paid: z.object({}) } },
          ({ step, steps }) => {
            const wait = step({
              waitFor: { paid: () => ({ done: true }) },
              timeout: { after: '15m', next: 'expired' },
            })
            const expired = step({ run: () => 'late' })
            const ship = step({ needs: { wait }, run: () => 'shipped' })
            return steps({ wait, expired, ship })
          },
        ),
      ),
    )
    expect(lanes(map)).toMatchObject({ wait: 0, ship: 0, expired: 1 })
    expect(drawn(map).sort()).toEqual(['wait goes to ship', 'wait may go to expired'])
    expect(map.stops[0]).toMatchObject({
      title: 'Wait',
      notes: ['Waits for paid', 'Times out after 15m'],
    })
  })

  it('returns a loop along an outer lane, beside every stop', () => {
    const map = toFlowMap(
      shape(
        ['edit', 'review', 'publish'],
        [
          ['edit', 'review'],
          ['review', 'edit', 'route'],
          ['review', 'publish', 'route'],
        ],
      ),
      { lane: 20 },
    )
    expect(drawn(map)).toEqual([
      'edit goes to review',
      'review may go to publish',
      'review loops to edit',
    ])
    expect(lanes(map)).toEqual({ edit: 0, review: 0, publish: 0 })
    expect(map.lanes).toBe(2)
    expect(map.tracks.at(-1)?.d).toContain(' 30')
  })

  it('gives a child wizard its own rows and lane below the step that runs it', () => {
    const inner = defineWizard({ name: 'inner', context: z.object({}) }, ({ step, steps }) => {
      const pick = step({ run: () => 1 })
      return steps({ pick, pack: step({ needs: { pick }, run: () => 2 }) })
    })
    const map = toFlowMap(
      inspect(
        defineWizard({ name: 'outer', context: z.object({}) }, ({ child, step, steps }) => {
          const ship = child(inner, { context: () => ({}) })
          return steps({ ship, pack: step({ needs: { ship }, run: () => 3 }) })
        }),
      ),
    )
    expect(map.children).toEqual([
      { path: ['ship'], name: 'inner', firstRow: 1, lastRow: 2, lane: 1 },
    ])
    expect(map.stops.map(({ step, lane }) => [[...step.path, step.id].join('/'), lane])).toEqual([
      ['ship', 0],
      ['ship/pick', 1],
      ['ship/pack', 1],
      ['pack', 0],
    ])
    expect(map.tracks.map(({ path, to }) => [...path, to].join('/'))).toEqual(['pack', 'ship/pack'])
  })

  it('stays narrow when any step can lead to any other', () => {
    const ids = numbered(12)
    const map = toFlowMap(
      shape(
        ids,
        ids.flatMap((from) => ids.map((to): Edge => [from, to, 'route'])),
      ),
    )
    expect(map.lanes).toBeLessThanOrEqual(3)
    // A step that leads to itself has no line of its own.
    expect(map.tracks).toHaveLength(12 * 11)
  })

  it('stays narrow when one step starts many others', () => {
    const tasks = numbered(30)
    const map = toFlowMap(
      shape(
        ['seed', ...tasks, 'join'],
        tasks.flatMap((id): Edge[] => [
          ['seed', id],
          [id, 'join', 'needs'],
        ]),
      ),
    )
    expect(map.lanes).toBeLessThanOrEqual(3)
    expect(map.tracks).toHaveLength(60)
    expect(map.tracks.some((track) => track.choice)).toBe(false)
  })

  it('lays out a chain of 12,000 steps without the call stack and in linear time', () => {
    const ids = numbered(12_000)
    let reads = 0
    const graph = shape(
      ids,
      ids.slice(1).map((id, i): Edge => [`s${i}`, id]),
    )
    const edges = graph.edges.map((edge) => ({
      ...edge,
      get from() {
        reads++
        return edge.from
      },
    }))
    const map = toFlowMap({ ...graph, edges })
    expect(map).toMatchObject({ lanes: 1, height: 12_000 * 64 })
    expect(rows(map)).toEqual(ids)
    expect(reads).toBeLessThan(20 * edges.length)
  })

  it('accepts step ids that are also keys of every object', () => {
    const ids = ['constructor', '__proto__', 'toString']
    const map = toFlowMap(
      shape(ids, [
        ['constructor', '__proto__'],
        ['__proto__', 'toString', 'route'],
      ]),
    )
    expect(rows(map)).toEqual(ids)
    expect(drawn(map)).toEqual(['constructor goes to __proto__', '__proto__ may go to toString'])
  })

  it('has nothing to draw for a manifest without steps', () => {
    expect(toFlowMap(shape([], []))).toMatchObject({ stops: [], tracks: [], height: 0 })
  })
})
