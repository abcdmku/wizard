/** Which lines of the map a run has already taken. */

import type { FlowMapTrack, Manifest, ManifestEdge } from '@openwizard/core/inspect'
import { stepKey } from '../types'
import type { StopState } from '../words/step'

const isReached = (state: StopState | undefined) =>
  state !== undefined && state !== 'idle' && state !== 'skipped'

/** Taken when a step times out or fails, never when it finishes. */
const isDetour = (kind: ManifestEdge['kind']) => kind === 'timeout' || kind === 'fallback'

export function travelledTracks(
  graph: Manifest,
  tracks: readonly FlowMapTrack[],
  states: ReadonlyMap<string, StopState>,
): readonly FlowMapTrack[] {
  const kinds = new Map<string, ManifestEdge['kind'][]>()
  const detoured = new Set<string>()
  for (const { from, to, kind, path } of graph.edges) {
    if (from === null) continue
    const key = JSON.stringify([path, from, to])
    kinds.set(key, [...(kinds.get(key) ?? []), kind])
    const target = stepKey(path, to)
    if (isDetour(kind) && isReached(states.get(target)) && hasLeft(states.get(stepKey(path, from))))
      detoured.add(target)
  }
  return tracks.filter(({ path, from, to }) => {
    const target = stepKey(path, to)
    if (!isReached(states.get(target))) return false
    const source = states.get(stepKey(path, from))
    const edges = kinds.get(JSON.stringify([path, from, to])) ?? []
    if (hasLeft(source)) return edges.some(isDetour)
    if (source !== 'done' && source !== 'undone') return false
    // A router that offered this step did not choose it if a timeout or failure led here instead.
    return edges.some((kind) => !isDetour(kind) && (kind !== 'route' || !detoured.has(target)))
  })
}

/** The step gave up, so only a timeout or a fallback leads on. */
const hasLeft = (state: StopState | undefined) => state === 'skipped' || state === 'failed'
