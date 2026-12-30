/** Which events a reader wants to see. */

import type { RunEvent } from '@openwizard/core'
import { stepKey } from '../types'
import { continues, eventSentence, isFailure, isTelling } from '../words/event'

/**
 * A group of events. `all` is every event a reader would notice, and `raw` adds the bookkeeping
 * of the machine.
 * @public
 */
export type EventKind = 'all' | 'steps' | 'failures' | 'events' | 'data' | 'raw'

/** What `EventLog` shows. Leave a field out to show everything. @public */
export interface EventFilter {
  /** Part of the sentence, the event type or the child path. */
  readonly text?: string
  /** Step key. Events inside the child wizard of the step count too. */
  readonly step?: string
  readonly kind?: EventKind
}

export const KINDS: readonly (readonly [EventKind, string])[] = [
  ['all', 'All events'],
  ['steps', 'Steps'],
  ['failures', 'Failures and retries'],
  ['events', 'Events and timers'],
  ['data', 'Data changes'],
  ['raw', 'With bookkeeping'],
]

function isOfKind(event: RunEvent, kind: EventKind): boolean {
  const { type } = event
  switch (kind) {
    case 'raw':
      return true
    case 'events':
      return /^event\.|^timer\.(scheduled|fired)|etryScheduled$/.test(type)
    case 'steps':
      return isTelling(event) && /^(step|transition|child)\./.test(type)
    case 'failures':
      return (
        isFailure(event) ||
        /rejected|dropped|expired/.test(type) ||
        (type === 'step.runStarted' && event.attempt > 1)
      )
    case 'data':
      return isTelling(event) && /^(input|context)\.|progress|validation/.test(type)
    default:
      return isTelling(event)
  }
}

/** The step an event is about, or the child wizard it happened in. */
export function eventStep(event: RunEvent): string {
  const step =
    'step' in event ? event.step : event.type === 'event.delivered' ? event.to : undefined
  return step === undefined ? event.path.join('/') : stepKey(event.path, step)
}

export const isFiltered = ({ text = '', step, kind = 'all' }: EventFilter): boolean =>
  text.trim() !== '' || step !== undefined || kind !== 'all'

/** The events that pass, with repeated edits and a failure told twice as one line each. */
export function filterEvents(
  events: readonly RunEvent[],
  { text = '', step, kind = 'all' }: EventFilter,
  show: (event: RunEvent) => RunEvent = (event) => event,
): readonly RunEvent[] {
  const needle = text.trim().toLowerCase()
  let last: RunEvent | undefined
  return events.filter((event) => {
    if (kind !== 'raw' && isTelling(event)) {
      const isRepeat = continues(event, last)
      if (isRepeat) return false
      last = event
    }
    if (!isOfKind(event, kind)) return false
    if (step !== undefined) {
      const key = eventStep(event)
      if (key !== step && !key.startsWith(`${step}/`)) return false
    }
    if (needle === '') return true
    const words = `${eventSentence(show(event))} ${event.type} ${event.path.join('/')}`
    return words.toLowerCase().includes(needle)
  })
}

/** Steps with at least one event, in the order they first appear. */
export function stepsIn(events: readonly RunEvent[]): readonly string[] {
  return [...new Set(events.map(eventStep))].filter((step) => step !== '')
}
