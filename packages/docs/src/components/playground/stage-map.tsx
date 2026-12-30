import type { Manifest } from '@openwizard/core/inspect'
import type { SyntheticEvent } from 'react'
import { useEffect, useRef } from 'react'
import { FlowMap } from '../map/flow-map'
import type { useFlowView } from '../map/flow-view'
import { type StopStates, stopKey } from '../map/run-stops'

interface StageMapProps {
  readonly graph: Manifest
  readonly live: StopStates | undefined
  readonly view: ReturnType<typeof useFlowView>
  readonly isCompact: boolean
  /** The step the run is at, to keep in sight. */
  readonly active: string | null
  readonly selected: string | null
  readonly onSelect: (key: string | null) => void
  readonly onPoint: (key: string | null) => void
}

/** The flow map. Pointing at a step previews its code, and choosing it keeps it selected. */
export function StageMap({
  graph,
  live,
  view,
  isCompact,
  active,
  selected,
  onSelect,
  onPoint,
}: StageMapProps) {
  const box = useRef<HTMLDivElement>(null)
  useEffect(() => {
    // Follow playback inside the scrollable map only. On phones the map is part of the page.
    const map = box.current
    if (!active || !map || map.scrollHeight <= map.clientHeight) return
    const row = map.querySelector(`[data-key="${CSS.escape(active)}"]`)
    if (!row) return
    const { top, bottom } = row.getBoundingClientRect()
    const bounds = map.getBoundingClientRect()
    if (top < bounds.top) map.scrollTop += top - bounds.top
    else if (bottom > bounds.bottom) map.scrollTop += bottom - bounds.bottom
  }, [active])
  const point = ({ target }: SyntheticEvent) =>
    onPoint((target instanceof Element && target.closest('li')?.dataset.key) || null)
  return (
    // biome-ignore lint/a11y/noStaticElementInteractions: hovering only previews what the buttons select
    <div
      ref={box}
      className="play-stage-map"
      onPointerOver={point}
      onPointerLeave={() => onPoint(null)}
      onFocus={point}
      onBlur={() => onPoint(null)}
    >
      <FlowMap
        graph={graph}
        live={live}
        row={isCompact ? 36 : 54}
        brief={isCompact}
        selected={selected}
        onSelect={({ step }) => {
          const key = stopKey(step.path, step.id)
          onSelect(key === selected ? null : key)
        }}
        faded={view.faded}
        collapsed={view.collapsed}
        onFold={view.fold}
      />
    </div>
  )
}
