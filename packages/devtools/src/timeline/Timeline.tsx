/** `<Timeline>`: drag through the history of a run and see the state it had at each moment. */

import { type CSSProperties, type ReactElement, useEffect } from 'react'
import { useEventBuffer } from '../events/event-buffer'
import type { DevtoolsTheme, RunSource, SnapshotLike } from '../types'
import { Root } from '../ui/Root'
import type { Redact } from '../values/redact'
import { type ReplayWindowStore, useReplayWindow } from './replay-window'
import { MissingStart, TimelineBar } from './TimelineBar'
import { useHistory } from './use-history'

/**
 * `<Timeline>` props. Pass `context`, the input `wizard.create` received, to reach back to the
 * first event when the timeline mounts after the run started. `onScrub` receives the run as it
 * was, child runs included, ready for `collectStatuses`. It receives `null` when the timeline
 * follows the run. `maxEvents` limits how much history is kept.
 * @public
 */
export interface TimelineProps {
  readonly source: RunSource
  readonly context?: unknown
  readonly onScrub?: (snapshot: SnapshotLike | null, seq: number) => void
  readonly maxEvents?: number
  /** A window from `createReplayWindow` that its owner has attached. */
  readonly store?: ReplayWindowStore
  readonly redact?: Redact
  readonly theme?: DevtoolsTheme
  readonly className?: string
  readonly style?: CSSProperties
}

/**
 * The history of a run as one line, coloured by what the run was doing. Drag it or use the arrow
 * keys to go back, and replay it from the start. Nothing runs again: each state is rebuilt from
 * recorded events.
 * @public
 */
export function Timeline(props: TimelineProps): ReactElement {
  const { source, maxEvents, onScrub } = props
  const store = useReplayWindow(source, {
    context: props.context,
    ...(maxEvents === undefined ? {} : { maxEvents }),
    ...(props.store === undefined ? {} : { store: props.store }),
  })
  const history = useHistory(source, useEventBuffer(source, maxEvents), store)
  const { past } = history
  const seq = history.moments[history.index]?.seq ?? history.from
  useEffect(() => {
    onScrub?.(past, seq)
  }, [onScrub, past, seq])
  return (
    <Root
      part="owd-timeline"
      theme={props.theme}
      className={props.className}
      style={props.style}
      redact={props.redact}
    >
      <TimelineBar history={history} />
      <MissingStart history={history} />
    </Root>
  )
}
