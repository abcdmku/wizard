/** The map with everything a reader can do to it. Whoever renders it holds the settings. */

import type { Manifest } from '@openwizard/core/inspect'
import { type ReactElement, useEffect, useMemo, useRef } from 'react'
import { useStable } from '../hooks/use-stable'
import type { Density } from '../settings/view'
import type { GraphSelection, StepStatusMap } from '../types'
import { FindStep } from './FindStep'
import { definitionPath, instanceGraph } from './instances'
import { Tree } from './Tree'
import { reveal, useFollow } from './use-follow'
import { findSteps, foldedPaths, keyOf, layOut, pathOf } from './visible'
import { Warnings } from './Warnings'

export interface GraphViewProps {
  readonly definition: Manifest
  readonly childPaths: readonly (readonly string[])[]
  readonly statuses: StepStatusMap | undefined
  /** The run as it is now, so the time bars keep their scale while `statuses` shows the past. */
  readonly latest?: StepStatusMap | undefined
  /** How far the bars of open steps reach. Defaults to the clock. */
  readonly now?: number | undefined
  /** Marks `now` across the bars. */
  readonly isPast?: boolean
  readonly active: string | null
  readonly selected: string | null
  /** The step on show elsewhere without being selected. */
  readonly shown?: string | null
  readonly density: Density
  readonly focus: boolean
  readonly fold: boolean
  readonly folds: Readonly<Record<string, boolean>>
  readonly find: string
  readonly showFind: boolean
  readonly follow: boolean
  readonly onSelect: (selection: GraphSelection | null) => void
  readonly onFolds: (folds: Readonly<Record<string, boolean>>) => void
  readonly onFind: (text: string) => void
}

export function GraphView(props: GraphViewProps): ReactElement {
  const { definition, statuses, selected, active, find } = props
  const childPaths = useStable(props.childPaths)
  const graph = useMemo(() => instanceGraph(definition, childPaths), [definition, childPaths])
  const matches = useMemo(() => findSteps(graph, find), [graph, find])
  const isFinding = find.trim() !== ''
  const { fold, density } = props
  const folds = useStable(props.folds)
  // A search looks inside every child wizard, so nothing stays folded meanwhile.
  const layout = useMemo(
    () => layOut(graph, density, isFinding ? [] : foldedPaths(graph, fold, folds)),
    [graph, density, fold, folds, isFinding],
  )
  const lit = useMemo(() => {
    if (isFinding) return new Set(matches)
    return props.focus ? pathOf(graph, selected) : undefined
  }, [graph, isFinding, matches, props.focus, selected])

  const box = useRef<HTMLDivElement>(null)
  // The map stays where it is while the reader looks at a step.
  const { isPaused, resume, pause } = useFollow(box, active, props.follow && selected === null)
  useEffect(() => {
    if (selected !== null) reveal(box.current, selected)
  }, [selected])

  const select = (key: string) => {
    const step = graph.nodes.find((node) => keyOf(node) === key)
    if (step === undefined || definitionPath(definition, step.path) === undefined) return
    props.onSelect({ id: step.id, path: step.path, key })
  }
  /** A match can sit in a folded child wizard, and should still be there after the search. */
  const goTo = (key: string) => {
    const owners = foldedPaths(graph, fold, folds)
      .map((path) => path.join('/'))
      .filter((owner) => key.startsWith(`${owner}/`))
    if (owners.length > 0)
      props.onFolds({ ...folds, ...Object.fromEntries(owners.map((owner) => [owner, false])) })
    select(key)
  }
  return (
    <>
      {props.showFind && (
        <div className="owd-tools">
          <FindStep
            text={find}
            matches={matches}
            total={graph.nodes.length}
            selected={selected}
            onText={props.onFind}
            onGo={goTo}
            onLeave={() => box.current?.querySelector<HTMLElement>('[tabindex="0"]')?.focus()}
          />
        </div>
      )}
      <div
        className="owd-scroll"
        ref={box}
        onWheel={pause}
        onTouchMove={pause}
        onPointerDown={(event) => event.target === event.currentTarget && pause()}
      >
        <Tree
          {...props}
          graph={graph}
          layout={layout}
          lit={lit}
          onPress={(key) => (key === selected ? props.onSelect(null) : select(key))}
          onMove={pause}
        />
        <Warnings graph={definition} />
      </div>
      {isPaused && active !== null && statuses !== undefined && (
        <button type="button" className="owd-button owd-resume" onClick={resume}>
          Follow the run
        </button>
      )}
    </>
  )
}
