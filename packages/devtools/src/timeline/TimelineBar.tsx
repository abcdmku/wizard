/** The timeline with its controls. Every part has a fixed place, so scrubbing moves nothing. */

import { type ReactElement, useContext } from 'react'
import { EventSentence } from '../events/EventSentence'
import { IconButton } from '../ui/IconButton'
import { ValuesContext } from '../values/context'
import { redactEvent } from '../values/redact'
import { eventSentence } from '../words/event'
import { duration } from '../words/time'
import { Scrubber } from './Scrubber'
import type { History } from './use-history'

export function TimelineBar({ history }: { readonly history: History }): ReactElement {
  const { moments, index, past, origin, isPlaying } = history
  const { redact } = useContext(ValuesContext)
  const raw = moments[index]?.event
  const event = raw && redactEvent(raw, redact)
  const start = history.from === 0 ? 'Before the run started' : 'Where the panel started watching'
  const text = event === undefined ? start : eventSentence(event)
  const isEmpty = moments.length < 2
  return (
    <div className="owd-timebar" data-past={past === null ? undefined : ''}>
      <IconButton
        icon={isPlaying ? 'pause' : 'play'}
        label={isPlaying ? 'Pause' : past === null ? 'Replay' : 'Play'}
        isDisabled={isEmpty}
        onPress={history.togglePlay}
      />
      <Scrubber history={history} text={text} />
      <p className="owd-moment" title={text}>
        {event === undefined ? text : <EventSentence event={event} />}
      </p>
      <span className="owd-moment-time">
        {event === undefined ? '' : `+${duration(event.at - (origin ?? event.at))}`}
      </span>
      <span className="owd-moment-place">
        {index} of {moments.length - 1}
      </span>
      <button
        type="button"
        className="owd-button owd-live"
        disabled={past === null}
        onClick={history.goLive}
      >
        {past === null ? 'Live' : 'Back to live'}
      </button>
    </div>
  )
}

/** Says why the timeline does not reach the first event. */
export function MissingStart({ history }: { readonly history: History }): ReactElement | null {
  if (history.from === 0) return null
  return (
    <p className="owd-hint">
      The history starts where the panel began to watch. Pass <code>context</code> to see it from
      the first event.
    </p>
  )
}
