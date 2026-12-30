/** What a reader sees of a flow: which child wizards are folded and which steps stand out. */

import {
  type FlowMap,
  type FlowMapStop,
  type Manifest,
  type ManifestStep,
  stepsAround,
  toFlowMap,
} from '@openwizard/core/inspect'
import type { Density } from '../settings/view'
import { stepKey } from '../types'
import type { StopState } from '../words/step'

export const keyOf = ({ path, id }: ManifestStep): string => stepKey(path, id)

/** Steps whose title, id, description, event or note contains the text, in reading order. */
export function findSteps(graph: Manifest, text: string): readonly string[] {
  const needle = text.trim().toLowerCase()
  if (needle === '') return []
  return toFlowMap(graph)
    .stops.filter(({ step, title, notes }) =>
      [title, step.id, step.description, ...notes, ...(step.waitsFor ?? [])].some((part) =>
        part?.toLowerCase().includes(needle),
      ),
    )
    .map(({ step }) => keyOf(step))
}

/** The selected step with everything that can lead to it or follow from it. */
export function pathOf(graph: Manifest, selected: string | null): ReadonlySet<string> | undefined {
  const step = graph.nodes.find((node) => keyOf(node) === selected)
  if (step === undefined) return undefined
  const { before, after } = stepsAround(graph, step)
  return new Set([step, ...before, ...after].map(keyOf))
}

/** Run paths of the child wizards to draw as one row. */
export function foldedPaths(
  graph: Manifest,
  fold: boolean,
  folds: Readonly<Record<string, boolean>>,
): readonly (readonly string[])[] {
  return graph.nodes
    .filter((node) => node.child !== undefined && (folds[keyOf(node)] ?? fold))
    .map((node) => [...node.path, node.id])
}

const ROW = { compact: 30, comfortable: 54, titles: 38 } as const

export interface Layout {
  readonly map: FlowMap
  readonly row: number
  readonly lane: number
}

/** Many parallel lines move closer together, so the names keep their room. */
export function layOut(
  graph: Manifest,
  density: Density,
  collapsed: readonly (readonly string[])[],
): Layout {
  const isDescribed = graph.nodes.some((node) => node.description !== undefined)
  const row = density === 'comfortable' && !isDescribed ? ROW.titles : ROW[density]
  const wide = toFlowMap(graph, { row, lane: 24, collapsed })
  if (wide.lanes <= 5) return { map: wide, row, lane: 24 }
  const lane = Math.max(14, Math.round(120 / wide.lanes))
  return { map: toFlowMap(graph, { row, lane, collapsed }), row, lane }
}

const WORST: readonly StopState[] = ['failed', 'retrying', 'waiting', 'running']

/** The worst state inside a folded child wizard, or its own when nothing in there stands out. */
export function worstInside(
  stop: FlowMapStop,
  states: ReadonlyMap<string, StopState>,
): StopState | undefined {
  const prefix = `${keyOf(stop.step)}/`
  const inside = new Set(
    [...states].flatMap(([key, state]) => (key.startsWith(prefix) ? state : [])),
  )
  return WORST.find((state) => inside.has(state))
}
