/** The filters and a scrolling list with one sentence per event. */

import type { RunEvent } from '@openwizard/core'
import {
  type ClipboardEvent,
  type KeyboardEvent,
  type ReactElement,
  type ReactNode,
  useCallback,
  useContext,
  useMemo,
} from 'react'
import { CopyButton } from '../ui/IconButton'
import { ValuesContext } from '../values/context'
import { redactEvent } from '../values/redact'
import { eventSentence, isFailure } from '../words/event'
import { duration } from '../words/time'
import { EventSentence } from './EventSentence'
import { FilterBar } from './FilterBar'
import { type EventFilter, filterEvents, isFiltered } from './filter'
import { ROW_HEIGHT, useWindowedRows } from './use-rows'

export interface EventListProps {
  readonly events: readonly RunEvent[]
  /** The time the others are measured from. */
  readonly origin: number | undefined
  readonly selected: RunEvent | undefined
  /** Rows after the selected one have not happened yet. */
  readonly dimsAhead?: boolean
  readonly filter: EventFilter
  readonly showFilter: boolean
  readonly onFilter: (filter: EventFilter) => void
  readonly onSelect: ((event: RunEvent) => void) | undefined
  /** Above the first event. */
  readonly children?: ReactNode
}

const timeOf = (event: RunEvent, origin: number | undefined) =>
  `+${duration(event.at - (origin ?? event.at))}`

function lineOf(event: RunEvent, origin: number | undefined): string {
  const where = event.path.length === 0 ? '' : `[${event.path.join('/')}] `
  return `${timeOf(event, origin).padEnd(9)} ${where}${eventSentence(event)}`
}

const rowOf = (target: EventTarget) =>
  target instanceof Element ? target.closest<HTMLElement>('[data-row]') : null

export function EventList(props: EventListProps): ReactElement {
  const { events, selected, filter, origin } = props
  const { redact } = useContext(ValuesContext)
  const show = useCallback((event: RunEvent) => redactEvent(event, redact), [redact])
  const rows = useMemo(() => filterEvents(events, filter, show), [events, filter, show])
  const position = useMemo(() => new Map(events.map((event, index) => [event, index])), [events])
  const placeOf = (event: RunEvent) => position.get(event) ?? 0
  const at = selected === undefined ? -1 : rows.indexOf(selected)
  const { box, start, end, onScroll } = useWindowedRows(rows.length, at)
  const copyAll = () => rows.map((event) => lineOf(show(event), origin)).join('\n')

  const onCopy = (event: ClipboardEvent) => {
    const row = rows[Number(rowOf(event.target)?.dataset.row ?? -1)]
    if (row === undefined || !getSelection()?.isCollapsed) return
    event.clipboardData.setData('text/plain', lineOf(show(row), origin))
    event.preventDefault()
  }
  const onKeyDown = (event: KeyboardEvent) => {
    const row = rowOf(event.target)?.parentElement
    const next =
      event.key === 'ArrowDown'
        ? row?.nextElementSibling
        : event.key === 'ArrowUp'
          ? row?.previousElementSibling
          : undefined
    if (!next) return
    event.preventDefault()
    next.querySelector<HTMLElement>('[data-row]')?.focus()
  }
  return (
    <>
      {props.showFilter && (
        <FilterBar events={events} filter={filter} onFilter={props.onFilter}>
          <CopyButton
            label={isFiltered(filter) ? 'Copy these events' : 'Copy the trace'}
            text={copyAll}
          />
        </FilterBar>
      )}
      <div className="owd-scroll" ref={box} onScroll={onScroll}>
        {props.children}
        {rows.length === 0 ? (
          <p className="owd-hint">
            {events.length === 0 ? 'Events appear here as the run moves.' : 'No event matches.'}
          </p>
        ) : (
          <ol
            className="owd-log"
            aria-label="Events"
            style={{
              paddingTop: start * ROW_HEIGHT,
              paddingBottom: (rows.length - end) * ROW_HEIGHT,
            }}
            onCopy={onCopy}
            onKeyDown={onKeyDown}
          >
            {rows.slice(start, end).map((event, offset) => (
              <Row
                // `step.progress` is told to observers only, with the number of the event before it.
                key={`${event.path.join('/')}:${event.seq}:${event.type}:${event.at}`}
                index={start + offset}
                event={show(event)}
                origin={origin}
                isSelected={event === selected}
                isAhead={
                  props.dimsAhead === true &&
                  selected !== undefined &&
                  placeOf(event) > placeOf(selected)
                }
                isTabStop={at < 0 ? offset === 0 : event === selected}
                onSelect={() => props.onSelect?.(event)}
              />
            ))}
          </ol>
        )}
      </div>
    </>
  )
}

function Row({
  index,
  event,
  origin,
  isSelected,
  isAhead,
  isTabStop,
  onSelect,
}: {
  readonly index: number
  readonly event: RunEvent
  readonly origin: number | undefined
  readonly isSelected: boolean
  readonly isAhead: boolean
  readonly isTabStop: boolean
  readonly onSelect: () => void
}): ReactElement {
  const inside = event.path.length === 0 ? '' : ` in ${event.path.join('/')}`
  return (
    <li style={{ height: ROW_HEIGHT }}>
      <button
        type="button"
        data-row={index}
        data-type={event.type}
        data-failure={isFailure(event) ? '' : undefined}
        data-ahead={isAhead ? '' : undefined}
        aria-current={isSelected ? 'true' : undefined}
        tabIndex={isTabStop ? 0 : -1}
        title={`${eventSentence(event)}${inside}`}
        onClick={onSelect}
      >
        <span className="owd-log-time">{timeOf(event, origin)}</span>{' '}
        <span className="owd-log-text">
          <EventSentence event={event} />
        </span>
        {inside !== '' && <span className="owd-log-path">{inside}</span>}
      </button>
      <CopyButton label="Copy this line" text={() => lineOf(event, origin)} />
    </li>
  )
}
