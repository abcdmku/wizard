/** How a reader looks at a flow: what is folded, what is in focus and what they search for. */
import { type Manifest, type ManifestStep, stepsAround, toFlowMap } from '@openwizard/core/inspect'
import { useCallback, useMemo, useState } from 'react'
import { stopKey } from './run-stops'

export const FLOW_VIEW = {
  density: 'comfortable' as string,
  /** Fade the steps that the selected one cannot reach and cannot be reached from. */
  focus: true,
  /** Draw child wizards as one row until the reader opens them. */
  fold: false,
}
export type FlowViewSettings = typeof FLOW_VIEW

export const DENSITIES = [
  ['comfortable', 'Comfortable'],
  ['compact', 'Compact'],
] as const

const keyOf = (step: ManifestStep) => stopKey(step.path, step.id)

/** Steps whose title, id, event, note or description contains the text. */
export function findSteps(graph: Manifest, query: string): readonly string[] {
  const text = query.trim().toLowerCase()
  if (!text) return []
  return toFlowMap(graph)
    .stops.filter(({ step, title, notes }) =>
      [title, step.id, step.description, ...notes, ...(step.waitsFor ?? [])].some((part) =>
        part?.toLowerCase().includes(text),
      ),
    )
    .map(({ step }) => keyOf(step))
}

export function useFlowView(graph: Manifest, settings: FlowViewSettings, selected: string | null) {
  const [query, setQuery] = useState('')
  /** Child wizards that differ from the `fold` setting. */
  const [flipped, setFlipped] = useState<ReadonlySet<string>>(new Set())

  const matches = useMemo(() => findSteps(graph, query), [graph, query])
  const children = useMemo(() => graph.nodes.filter((node) => node.child), [graph])
  const isSearching = query.trim() !== ''

  // A search looks inside every child wizard, so nothing stays folded meanwhile.
  const collapsed = useMemo(
    () =>
      isSearching
        ? []
        : children
            .filter((step) => settings.fold !== flipped.has(keyOf(step)))
            .map((step) => [...step.path, step.id]),
    [children, flipped, settings.fold, isSearching],
  )

  const faded = useMemo(() => {
    const step = graph.nodes.find((node) => keyOf(node) === selected)
    let lit: ReadonlySet<string> | undefined
    if (isSearching) lit = new Set(matches)
    else if (settings.focus && step) {
      const { before, after } = stepsAround(graph, step)
      lit = new Set([step, ...before, ...after].map(keyOf))
    }
    return lit && new Set(graph.nodes.map(keyOf).filter((key) => !lit.has(key)))
  }, [graph, selected, settings.focus, isSearching, matches])

  const fold = useCallback((path: readonly string[]) => {
    const key = JSON.stringify(path)
    setFlipped((last) => {
      const next = new Set(last)
      if (!next.delete(key)) next.add(key)
      return next
    })
  }, [])

  return { query, setQuery, matches, collapsed, faded, fold, hasChildren: children.length > 0 }
}
