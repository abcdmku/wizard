/**
 * The reading order of a flow map: which connections to draw, which ones loop back, and the row
 * each step gets. Every walk is iterative, so a chain of thousands of steps is safe.
 * @internal
 */

import type { Group } from './groups'
import type { ManifestEdge } from './types'

export interface Link {
  readonly from: string
  readonly to: string
  /** The line is only taken when a hook, a timeout or a failure selects it. */
  readonly choice: boolean
}

export interface MapOrder {
  /** Step ids from top to bottom. */
  readonly ids: readonly string[]
  /** Links that point down the map, without the ones another route already implies. */
  readonly forward: readonly Link[]
  /** Links that return to a step above. */
  readonly loops: readonly Link[]
}

const RANK: Readonly<Record<ManifestEdge['kind'], number>> = {
  start: 0,
  next: 0,
  needs: 1,
  route: 2,
  fallback: 3,
  timeout: 4,
}

/** Lookup lists keyed by one end of a link. */
export function groupLinks(links: readonly Link[], end: 'from' | 'to'): Map<string, Link[]> {
  const groups = new Map<string, Link[]>()
  for (const link of links) {
    const list = groups.get(link[end])
    if (list) list.push(link)
    else groups.set(link[end], [link])
  }
  return groups
}

/** The most certain kind wins, but a need never starts a step that a router has to choose. */
function describesBetter(edge: ManifestEdge, known: ManifestEdge): boolean {
  if (edge.kind === 'route' && known.kind === 'needs') return true
  if (edge.kind === 'needs' && known.kind === 'route') return false
  return RANK[edge.kind] < RANK[known.kind]
}

/** One link per connected pair, in the order to follow them. */
function linksOf(group: Group): Link[] {
  const best = new Map<string, ManifestEdge>()
  for (const edge of group.edges) {
    if (edge.from === null || edge.from === edge.to || !group.nodes.has(edge.to)) continue
    const key = JSON.stringify([edge.from, edge.to])
    const known = best.get(key)
    if (!known || describesBetter(edge, known)) best.set(key, edge)
  }
  return [...best.values()]
    .sort((a, b) => RANK[a.kind] - RANK[b.kind])
    .map((edge) => ({ from: edge.from ?? '', to: edge.to, choice: RANK[edge.kind] > 1 }))
}

/** Depth-first from the starts. A link into a step that is still open closes a loop. */
function splitLoops(roots: readonly string[], links: readonly Link[]) {
  const bySource = groupLinks(links, 'from')
  const state = new Map<string, 'open' | 'closed'>()
  const loops = new Set<Link>()
  for (const root of roots) {
    if (state.has(root)) continue
    state.set(root, 'open')
    const stack = [{ id: root, next: 0 }]
    for (let top = stack.at(-1); top; top = stack.at(-1)) {
      const link = bySource.get(top.id)?.[top.next++]
      if (!link) {
        state.set(top.id, 'closed')
        stack.pop()
      } else if (state.get(link.to) === 'open') loops.add(link)
      else if (!state.has(link.to)) {
        state.set(link.to, 'open')
        stack.push({ id: link.to, next: 0 })
      }
    }
  }
  return { loops: [...loops], forward: links.filter((link) => !loops.has(link)) }
}

/** Topological order that finishes one branch before it starts the next. Starts stay on top. */
function sortSteps(ids: readonly string[], starts: ReadonlySet<string>, forward: readonly Link[]) {
  const bySource = groupLinks(forward, 'from')
  const waiting = new Map<string, number>()
  for (const { to } of forward) waiting.set(to, (waiting.get(to) ?? 0) + 1)
  const free = ids.filter((id) => !waiting.has(id))
  const top = free.filter((id) => starts.has(id))
  const sorted: string[] = []
  const ready: string[] = []
  const place = (id: string) => {
    sorted.push(id)
    const freed: string[] = []
    for (const { to } of bySource.get(id) ?? []) {
      const left = (waiting.get(to) ?? 0) - 1
      waiting.set(to, left)
      if (left === 0) freed.push(to)
    }
    return freed
  }
  // Steps that start together sit together. The first one's line continues straight below them.
  const queued = [...top, ...free.filter((id) => !starts.has(id))].map(place)
  for (const freed of queued.reverse()) ready.push(...freed.reverse())
  for (let id = ready.pop(); id !== undefined; id = ready.pop()) ready.push(...place(id).reverse())
  return sorted
}

/**
 * Drop a certain link when a longer certain route already leads from the same step to the same
 * place. `request → route → pay` says enough, so `request → pay` would only add a line.
 */
function withoutImplied(ids: readonly string[], forward: readonly Link[]): Link[] {
  const row = new Map(ids.map((id, index) => [id, index]))
  const rowOf = (id: string) => row.get(id) ?? 0
  const byTarget = groupLinks(forward, 'to')
  const implied = new Set<Link>()
  for (const incoming of byTarget.values()) {
    if (incoming.length < 2) continue
    const top = Math.min(...incoming.map((link) => rowOf(link.from)))
    const direct = new Map(incoming.map((link) => [link.from, link]))
    const seen = new Set(direct.keys())
    const queue = [...seen]
    for (let id = queue.pop(); id !== undefined; id = queue.pop()) {
      for (const { from, choice } of byTarget.get(id) ?? []) {
        const shortcut = direct.get(from)
        if (shortcut && !shortcut.choice && !choice) implied.add(shortcut)
        if (seen.has(from) || rowOf(from) < top) continue
        seen.add(from)
        queue.push(from)
      }
    }
  }
  return forward.filter((link) => !implied.has(link))
}

export function orderGroup(group: Group): MapOrder {
  const ids = [...group.nodes.keys()]
  const starts = new Set(ids.filter((id) => group.nodes.get(id)?.start))
  const { loops, forward } = splitLoops([...starts, ...ids], linksOf(group))
  const sorted = sortSteps(ids, starts, forward)
  return { ids: sorted, forward: withoutImplied(sorted, forward), loops }
}
