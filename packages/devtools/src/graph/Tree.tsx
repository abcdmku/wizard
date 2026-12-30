/** The rows and lines of the map. One row at a time takes the focus, and the arrow keys move it. */

import type { FlowMapStop, Manifest } from '@openwizard/core/inspect'
import {
  type CSSProperties,
  type KeyboardEvent,
  type MouseEvent,
  type ReactElement,
  useMemo,
  useState,
} from 'react'
import { useNow } from '../hooks/use-now'
import type { StepStatusMap } from '../types'
import { type StopState, stopState } from '../words/step'
import { isWallClock } from '../words/time'
import type { GraphViewProps } from './GraphView'
import { definitionPath } from './instances'
import { Rails } from './Rails'
import { Row } from './Row'
import { timeScale } from './time-scale'
import { travelledTracks } from './travelled'
import { rowsOf } from './use-follow'
import { keyOf, type Layout, worstInside } from './visible'

interface TreeProps extends GraphViewProps {
  readonly graph: Manifest
  readonly layout: Layout
  readonly lit: ReadonlySet<string> | undefined
  readonly onPress: (key: string) => void
  /** The keyboard moved through the map. */
  readonly onMove: () => void
}

export function Tree(props: TreeProps): ReactElement {
  const { definition, graph, layout, statuses, lit, selected, active, folds } = props
  const { map, row, lane } = layout
  const states = useMemo(() => statusStates(graph, statuses), [graph, statuses])
  const latest = props.latest ?? statuses
  const latestStates = useMemo(() => statusStates(graph, latest), [graph, latest])
  const hasClock = Object.values(statuses ?? {}).some(
    ({ status, enteredAt = 0 }) => status === 'active' && isWallClock(enteredAt),
  )
  const clock = useNow(props.now === undefined && hasClock, statuses)
  const now = props.now ?? clock
  const liveNow = props.isPast ? undefined : now
  const scale = useMemo(
    () => latest && latestStates && timeScale(latest, latestStates, liveNow),
    [latest, latestStates, liveNow],
  )
  const travelled = useMemo(
    () => (states === undefined ? [] : travelledTracks(graph, map.tracks, states)),
    [graph, map, states],
  )
  const [focused, setFocused] = useState<string | null>(null)
  const visible = new Set(map.stops.map(({ step }) => keyOf(step)))
  const tabStop =
    [focused, selected, active].find((key) => key !== null && visible.has(key)) ??
    (map.stops[0] && keyOf(map.stops[0].step))

  const setFold = (stop: FlowMapStop, isFolded: boolean) =>
    props.onFolds({ ...folds, [keyOf(stop.step)]: isFolded })
  const stopAt = (target: EventTarget) => {
    const key =
      target instanceof Element && target.closest<HTMLElement>('[data-step]')?.dataset.step
    return map.stops.find(({ step }) => keyOf(step) === key)
  }
  const onClick = (event: MouseEvent) => {
    const stop = stopAt(event.target)
    if (stop === undefined) return
    if (event.target instanceof Element && event.target.closest('[data-fold]'))
      setFold(stop, stop.hidden === undefined)
    else props.onPress(keyOf(stop.step))
  }
  const onKeyDown = (event: KeyboardEvent<HTMLElement>) => {
    const stop = stopAt(event.target)
    if (stop === undefined || event.ctrlKey || event.metaKey || event.altKey) return
    const rows = rowsOf(event.currentTarget)
    const at = map.stops.indexOf(stop)
    const canFold = stop.step.child !== undefined
    const goTo = (index: number) => {
      rows[Math.max(0, Math.min(rows.length - 1, index))]?.focus()
      props.onMove()
    }
    switch (event.key) {
      case 'ArrowDown':
        goTo(at + 1)
        break
      case 'ArrowUp':
        goTo(at - 1)
        break
      case 'Home':
        goTo(0)
        break
      case 'End':
        goTo(rows.length - 1)
        break
      case 'ArrowRight':
        if (canFold && stop.hidden !== undefined) setFold(stop, false)
        break
      case 'ArrowLeft':
        if (canFold && stop.hidden === undefined) setFold(stop, true)
        break
      case 'Enter':
      case ' ':
        props.onPress(keyOf(stop.step))
        break
      case 'Escape':
        if (selected === null) return
        props.onSelect(null)
        break
      default:
        return
    }
    event.preventDefault()
  }
  const longest = Math.max(8, ...map.stops.map(({ title }) => title.length))
  const size = {
    '--owd-rails': `${map.width}px`,
    '--owd-row': `${row}px`,
    '--owd-names': `${longest}ch`,
    '--owd-now': props.isPast && scale && now !== undefined ? `${scale(now) * 100}%` : undefined,
  } as CSSProperties
  return (
    <div
      className="owd-map"
      role="tree"
      aria-label={`Steps of ${graph.name}`}
      style={size}
      data-live={statuses === undefined ? undefined : ''}
      data-lit={lit === undefined ? undefined : ''}
      data-past={props.isPast ? '' : undefined}
      onClick={onClick}
      onKeyDown={onKeyDown}
      onFocus={(event) => setFocused(event.target.dataset.step ?? null)}
    >
      {map.children.map((child) => (
        <div
          key={JSON.stringify(child.path)}
          className="owd-child"
          aria-hidden="true"
          style={{
            top: child.firstRow * row,
            height: (child.lastRow - child.firstRow + 1) * row,
            left: child.lane * lane,
          }}
        />
      ))}
      {map.stops.map((stop) => {
        const key = keyOf(stop.step)
        return (
          <Row
            key={key}
            stop={stop}
            info={statuses?.[key]}
            state={states?.get(key)}
            inside={stop.hidden === undefined || !states ? undefined : worstInside(stop, states)}
            isDescribed={props.density === 'comfortable' && stop.step.description !== undefined}
            canSelect={definitionPath(definition, stop.step.path) !== undefined}
            isSelected={key === selected}
            isShown={selected === null && key === props.shown}
            isActive={key === active}
            isFaded={lit !== undefined && !lit.has(key)}
            isTabStop={key === tabStop}
            scale={scale}
            now={now}
          />
        )
      })}
      <Rails map={map} states={shownStates(map.stops, states)} travelled={travelled} lit={lit} />
    </div>
  )
}

function statusStates(
  graph: Manifest,
  statuses: StepStatusMap | undefined,
): ReadonlyMap<string, StopState> | undefined {
  if (statuses === undefined) return undefined
  return new Map(
    graph.nodes.map((step) => {
      const info = statuses[keyOf(step)]
      return [keyOf(step), info === undefined ? 'idle' : stopState(info, step)]
    }),
  )
}

/** A folded child wizard takes the worst state inside it. */
function shownStates(
  stops: readonly FlowMapStop[],
  states: ReadonlyMap<string, StopState> | undefined,
): ReadonlyMap<string, StopState> | undefined {
  if (states === undefined || stops.every(({ hidden }) => hidden === undefined)) return states
  const shown = new Map(states)
  for (const stop of stops) {
    const worst = stop.hidden === undefined ? undefined : worstInside(stop, states)
    if (worst !== undefined) shown.set(keyOf(stop.step), worst)
  }
  return shown
}
