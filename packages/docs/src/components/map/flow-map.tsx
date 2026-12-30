import {
  type FlowMapOptions,
  type FlowMapStop,
  type Manifest,
  toFlowMap,
} from '@openwizard/core/inspect'
import { ChevronDown, ChevronRight } from 'lucide-react'
import { type CSSProperties, type KeyboardEvent, type ReactNode, useMemo } from 'react'
import { Rails } from './rails'
import { type StopStates, stopKey } from './run-stops'

/** `Waits for decided, times out after 2d` */
const sentence = (notes: readonly string[]) =>
  notes.map((note, i) => (i ? note.charAt(0).toLowerCase() + note.slice(1) : note)).join(', ')

interface FlowMapProps {
  readonly graph: Manifest
  /** States of a live run. */
  readonly live?: StopStates | undefined
  readonly selected?: string | null
  readonly onSelect?: ((stop: FlowMapStop) => void) | undefined
  readonly row?: number
  readonly lane?: number
  /** Leaves the descriptions out. */
  readonly brief?: boolean
  /** Replaces the note at the end of a row. */
  readonly note?: (key: string) => ReactNode
  /** Steps to push into the background, by `stopKey`. */
  readonly faded?: ReadonlySet<string> | undefined
  readonly collapsed?: FlowMapOptions['collapsed']
  /** Fold or unfold the child wizard at a run path. */
  readonly onFold?: ((path: readonly string[], isFolded: boolean) => void) | undefined
}

const buttonsOf = (list: Element) => [
  ...list.querySelectorAll<HTMLElement>(':scope > li > .flow-row'),
]

/** Up and Down move between steps. Right and Left unfold and fold a child wizard. */
function move(event: KeyboardEvent<HTMLOListElement>) {
  const target = event.target
  if (!(target instanceof HTMLElement) || !target.classList.contains('flow-row')) return
  const rows = buttonsOf(event.currentTarget)
  const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
  const fold = target.parentElement?.querySelector<HTMLElement>('.flow-fold')
  if (step) rows[rows.indexOf(target) + step]?.focus()
  else if (event.key === 'ArrowRight' && fold?.getAttribute('aria-expanded') === 'false')
    fold.click()
  else if (event.key === 'ArrowLeft' && fold?.getAttribute('aria-expanded') === 'true') fold.click()
  else return
  event.preventDefault()
}

/** A flow from top to bottom, one row per step. */
export function FlowMap({
  graph,
  live,
  selected,
  onSelect,
  row = 54,
  lane = 24,
  brief = false,
  note,
  faded,
  collapsed,
  onFold,
}: FlowMapProps) {
  const map = useMemo(
    () => toFlowMap(graph, { row, lane, ...(collapsed ? { collapsed } : {}) }),
    [graph, row, lane, collapsed],
  )
  const size: CSSProperties = {
    ['--rails' as string]: `${map.width}px`,
    ['--row' as string]: `${row}px`,
  }
  return (
    <div className="flow-map" style={size} data-live={live ? '' : undefined}>
      {map.children.map((child) => (
        <div
          key={JSON.stringify(child.path)}
          className="flow-child"
          style={{
            top: child.firstRow * row,
            height: (child.lastRow - child.firstRow + 1) * row,
            left: child.lane * lane,
          }}
        />
      ))}
      <ol onKeyDown={move}>
        {map.stops.map((stop) => {
          const { step, title, notes, hidden } = stop
          const key = stopKey(step.path, step.id)
          const path = [...step.path, step.id]
          const state = live?.get(key)
          const text = state?.text || (live ? '' : sentence(notes))
          const label = (
            <>
              <span className="flow-line">
                <strong>{title}</strong>
                {note
                  ? note(key)
                  : text && (
                      <span className="flow-note" title={text}>
                        {text}
                      </span>
                    )}
              </span>
              {!brief && step.description && (
                <span className="flow-about" title={step.description}>
                  {step.description}
                </span>
              )}
            </>
          )
          const canFold = onFold && step.child
          return (
            <li
              key={key}
              data-key={key}
              data-state={state?.kind}
              data-faded={faded?.has(key) ? '' : undefined}
              data-child={canFold ? '' : undefined}
            >
              {onSelect ? (
                <button
                  type="button"
                  className="flow-row"
                  aria-pressed={selected === key}
                  onClick={() => onSelect(stop)}
                >
                  {label}
                </button>
              ) : (
                <div className="flow-row">{label}</div>
              )}
              {canFold && (
                <button
                  type="button"
                  className="flow-fold"
                  aria-expanded={hidden === undefined}
                  aria-label={`Steps of ${title}`}
                  onClick={() => onFold(path, hidden === undefined)}
                >
                  {hidden === undefined ? <ChevronDown /> : <ChevronRight />}
                </button>
              )}
            </li>
          )
        })}
      </ol>
      <Rails {...map} live={live} faded={faded} />
    </div>
  )
}
