/** Look up the steps of a manifest by run path, including the indexed paths of mapped children. */

import { type Manifest, type ManifestStep, toFlowMap } from '@openwizard/core/inspect'
import { definitionPath } from './graph/instances'
import { stepKey } from './types'

export interface FlowIndex {
  node(path: readonly string[], id: string): ManifestStep | undefined
  /** The words the map writes beside the stop, or the id without a manifest. */
  title(path: readonly string[], id: string): string
  /** Short facts about the step, such as `Retries 2 times`. */
  notes(path: readonly string[], id: string): readonly string[]
}

const cache = new WeakMap<Manifest, FlowIndex>()
const EMPTY: FlowIndex = { node: () => undefined, title: (_path, id) => id, notes: () => [] }

export function flowIndex(graph: Manifest | undefined): FlowIndex {
  if (graph === undefined) return EMPTY
  const known = cache.get(graph)
  if (known !== undefined) return known
  const stops = new Map(
    toFlowMap(graph).stops.map((stop) => [stepKey(stop.step.path, stop.step.id), stop]),
  )
  const find = (path: readonly string[], id: string) => {
    const defined = definitionPath(graph, path)
    return defined === undefined ? undefined : stops.get(stepKey(defined, id))
  }
  const index: FlowIndex = {
    node: (path, id) => find(path, id)?.step,
    title: (path, id) => find(path, id)?.title ?? id,
    notes: (path, id) => find(path, id)?.notes ?? [],
  }
  cache.set(graph, index)
  return index
}
