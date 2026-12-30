/** `<EventLog>`: what happened in a run, one sentence per event, newest at the bottom. */

import type { RunEvent } from '@openwizard/core'
import type { CSSProperties, ReactElement } from 'react'
import { useControlled } from '../hooks/use-controlled'
import type { DevtoolsTheme, RunSource } from '../types'
import { Root } from '../ui/Root'
import type { Redact } from '../values/redact'
import { EventList } from './EventList'
import { useBufferedEvents, useEventBuffer } from './event-buffer'
import type { EventFilter } from './filter'

/**
 * `<EventLog>` props: a live `source` (a run) or a static `events` array. The log keeps `filter`
 * itself unless you pass it. `onSelect` receives the pressed event and `selectedSeq` marks a row.
 * `maxRows` limits the live buffer (2000 by default).
 * @public
 */
export interface EventLogProps {
  readonly source?: RunSource
  readonly events?: readonly RunEvent[]
  readonly filter?: EventFilter
  readonly onFilterChange?: (filter: EventFilter) => void
  /** Show the filters (default `true`). */
  readonly showFilter?: boolean
  readonly onSelect?: (event: RunEvent) => void
  readonly selectedSeq?: number | null
  readonly maxRows?: number
  readonly redact?: Redact
  readonly theme?: DevtoolsTheme
  readonly className?: string
  readonly style?: CSSProperties
}

const EVERYTHING: EventFilter = {}

/**
 * The story of a run: a sentence for each event a reader would notice, live from `source` or
 * from the given `events`. Press a row to select it (`onSelect(event)`).
 * @public
 */
export function EventLog(props: EventLogProps): ReactElement {
  const buffer = useEventBuffer(
    props.events === undefined ? props.source : undefined,
    props.maxRows,
  )
  const buffered = useBufferedEvents(buffer)
  const events = props.events ?? buffered
  const [filter, setFilter] = useControlled(props.filter, EVERYTHING, props.onFilterChange)
  return (
    <Root
      part="owd-events"
      theme={props.theme}
      className={props.className}
      style={props.style}
      redact={props.redact}
    >
      <EventList
        events={events}
        origin={events[0]?.at}
        selected={events.find(
          (event) => event.seq === props.selectedSeq && event.path.length === 0,
        )}
        filter={filter}
        showFilter={props.showFilter ?? true}
        onFilter={setFilter}
        onSelect={props.onSelect}
      />
    </Root>
  )
}
