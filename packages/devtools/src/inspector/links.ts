/** The steps around one step, with the condition under which each one counts. */

import type { Manifest } from '@openwizard/core/inspect'
import type { RunFacts, StepRef } from '../facts'
import { flowIndex } from '../flow-index'
import { definitionPath } from '../graph/instances'
import { statusInfo } from '../status'
import { type StopState, stopState } from '../words/step'

export interface StepLink extends StepRef {
  readonly title: string
  readonly state: StopState
  /** Such as `if it times out`. */
  readonly hint?: string
}

function linker(graph: Manifest | undefined, run: RunFacts | undefined, path: readonly string[]) {
  const index = flowIndex(graph)
  return (id: string, hint?: string): StepLink => {
    const step = run?.steps[id]
    return {
      path,
      id,
      title: index.title(path, id),
      state: step === undefined ? 'idle' : stopState(statusInfo(step), index.node(path, id)),
      ...(hint === undefined ? {} : { hint }),
    }
  }
}

export function needsOf(
  graph: Manifest | undefined,
  run: RunFacts | undefined,
  { path, id }: StepRef,
): readonly StepLink[] {
  const link = linker(graph, run, path)
  const needs = Object.values(flowIndex(graph).node(path, id)?.needs ?? {})
  return needs.flatMap(({ kind, steps }) =>
    steps.map((step) =>
      link(step, kind === 'any' ? 'any one' : kind === 'optional' ? 'if it runs' : undefined),
    ),
  )
}

const HINTS = {
  next: undefined,
  needs: undefined,
  route: 'if chosen',
  timeout: 'if it times out',
  fallback: 'if it fails',
} as const

export function nextOf(
  graph: Manifest | undefined,
  run: RunFacts | undefined,
  { path, id }: StepRef,
): readonly StepLink[] {
  if (graph === undefined) return []
  const own = definitionPath(graph, path)?.join('/')
  const link = linker(graph, run, path)
  const links = new Map<string, StepLink>()
  for (const edge of graph.edges) {
    if (edge.from !== id || edge.path.join('/') !== own || edge.kind === 'start') continue
    // A step reached in several ways is one link, and the way without a condition wins.
    const known = links.get(edge.to)
    const next = link(edge.to, HINTS[edge.kind])
    if (known === undefined || next.hint === undefined) links.set(edge.to, next)
  }
  const isCertain = ({ hint }: StepLink) => hint === undefined
  const all = [...links.values()]
  return [...all.filter(isCertain), ...all.filter((link) => !isCertain(link))]
}
