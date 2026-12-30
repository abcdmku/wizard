/**
 * Graph analysis of a wizard: dependency cycles (definition problems), navigation cycles and
 * unreachable steps (warnings).
 * @internal
 */

import type { ManifestWarning } from './index'

export class StepGraph {
  private readonly nextEdges = new Map<string, Set<string>>()
  private readonly needEdges = new Map<string, readonly string[]>()

  constructor(private readonly ids: readonly string[]) {}

  edges(from: string, to: readonly string[]): void {
    let set = this.nextEdges.get(from)
    if (set === undefined) {
      set = new Set()
      this.nextEdges.set(from, set)
    }
    for (const t of to) set.add(t)
  }
  needs(step: string, producers: readonly string[]): void {
    this.needEdges.set(step, producers)
  }

  /** Simple cycles over `needs` edges (each reported once, in discovery order). */
  dependencyCycles(): readonly (readonly string[])[] {
    return findCycles(this.ids, (id) =>
      (this.needEdges.get(id) ?? []).filter((d) => this.needEdges.has(d) || d === id),
    )
  }

  /** Cycles through static `next` / `timeout.next` edges: allowed (loops), reported as advice. */
  warnNavigationCycles(path: readonly string[], out: ManifestWarning[]): void {
    for (const cycle of findCycles(this.ids, (id) => [...(this.nextEdges.get(id) ?? [])])) {
      out.push({
        code: 'NAV_CYCLE',
        message: `navigation cycle: ${cycle.join(' -> ')} (allowed; make sure a guard, next function, or external event breaks it)`,
        step: cycle[0] as string,
        path,
      })
    }
  }

  /** Steps with no path from start through normal, alternate or data activation edges. */
  warnUnreachable(start: readonly string[], path: readonly string[], out: ManifestWarning[]): void {
    // Starts have already been validated. Set iteration also visits newly added targets.
    const reached = new Set(start)
    for (const id of reached) {
      for (const target of this.nextEdges.get(id) ?? []) reached.add(target)
    }
    for (const id of this.ids) {
      if (reached.has(id)) continue
      out.push({
        code: 'UNREACHABLE',
        message: `step '${id}' is not reachable from start`,
        step: id,
        path,
      })
    }
  }
}

/** Simple cycles of a directed graph (each reported once, in discovery order). */
function findCycles(
  ids: readonly string[],
  edgesOf: (id: string) => readonly string[],
): readonly (readonly string[])[] {
  const cycles: string[][] = []
  const reported = new Set<string>()
  // An index is the node's active DFS frame. -1 means all its edges have been visited.
  const position = new Map<string, number>()
  const stack: { id: string; edges: readonly string[]; index: number }[] = []
  function visit(id: string): void {
    const start = position.get(id)
    if (start === undefined) {
      position.set(id, stack.length)
      stack.push({ id, edges: edgesOf(id), index: 0 })
    } else if (start >= 0) {
      const cycle = stack.slice(start).map((frame) => frame.id)
      cycle.push(id)
      const key = JSON.stringify([...cycle].sort())
      if (!reported.has(key)) cycles.push(cycle)
      reported.add(key)
    }
  }
  for (const id of ids) {
    visit(id)
    for (let frame = stack.at(-1); frame; frame = stack.at(-1)) {
      const next = frame.edges[frame.index++]
      if (next !== undefined) visit(next)
      else {
        position.set(frame.id, -1)
        stack.pop()
      }
    }
  }
  return cycles
}
