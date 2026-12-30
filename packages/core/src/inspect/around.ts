/**
 * `stepsAround(graph, step)` — which steps can lead to a step and which can follow it, across
 * child wizards. A renderer uses it to light up one path through a large flow.
 *
 * @packageDocumentation
 */

import { type Group, groupByPath } from './groups'
import type { Manifest, ManifestStep } from './types'

/** The steps on either side of one step. A step inside a loop is on both. @public */
export interface StepsAround {
  /** Steps that can run earlier on a path to this one, and the child steps that own it. */
  readonly before: ReadonlySet<ManifestStep>
  /** Steps that can run later on a path from this one, including the wizard it runs. */
  readonly after: ReadonlySet<ManifestStep>
}

type Side = 'from' | 'to'

/** Ids reachable from `id` when every edge is followed towards `side`. */
function reach(group: Group, id: string, side: Side): Set<string> {
  const other: Side = side === 'to' ? 'from' : 'to'
  const next = new Map<string | null, string[]>()
  for (const edge of group.edges) {
    const target = edge[side]
    if (target === null) continue
    const list = next.get(edge[other])
    if (list) list.push(target)
    else next.set(edge[other], [target])
  }
  const seen = new Set<string>()
  const queue = [id]
  for (let current = queue.pop(); current !== undefined; current = queue.pop())
    for (const target of next.get(current) ?? [])
      if (!seen.has(target)) {
        seen.add(target)
        queue.push(target)
      }
  return seen
}

/**
 * Find every step that can lead to `step` and every step that can follow it. The answer covers
 * declared routes, so a hook may still rule some of them out at run time.
 * @public
 */
export function stepsAround(graph: Manifest, step: ManifestStep): StepsAround {
  const groups = groupByPath(graph)
  const before = new Set<ManifestStep>()
  const after = new Set<ManifestStep>()

  const addInside = (path: readonly string[], into: Set<ManifestStep>) => {
    for (const node of graph.nodes)
      if (path.length <= node.path.length && path.every((part, i) => node.path[i] === part))
        into.add(node)
  }
  const collect = (path: readonly string[], id: string, side: Side, into: Set<ManifestStep>) => {
    const group = groups.get(JSON.stringify(path))
    if (!group) return
    for (const found of reach(group, id, side)) {
      const node = group.nodes.get(found)
      if (!node) continue
      into.add(node)
      if (node.child) addInside([...path, found], into)
    }
  }

  addInside([...step.path, step.id], after)
  // Climb from the step's own wizard to the root. Each owner began before the step inside it.
  for (let depth = step.path.length; depth >= 0; depth--) {
    const path = step.path.slice(0, depth)
    const id = depth === step.path.length ? step.id : (step.path[depth] ?? '')
    collect(path, id, 'from', before)
    collect(path, id, 'to', after)
    const owner = groups.get(JSON.stringify(path))?.nodes.get(id)
    if (owner && owner !== step) before.add(owner)
  }
  before.delete(step)
  after.delete(step)
  return { before, after }
}
