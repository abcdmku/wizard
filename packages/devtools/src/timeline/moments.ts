/**
 * The moments of a run: one per event a reader would notice, plus the state it starts from. The
 * event list shows a row and the timeline a tick for each of them.
 */

import { type AnyWizardDefinition, type RunEvent, replay } from '@openwizard/core'
import type { SnapshotLike } from '../types'
import { continues, isFailure, isTelling } from '../words/event'
import { type Tone, toneOf } from '../words/headline'
import { withChildren } from './replay-children'
import { type ReplayState, type ReplayWindow, stateAt } from './replay-window'

export interface Moment {
  /** What happened. Absent for the first moment, before anything did. */
  readonly event?: RunEvent
  /** How many of the events it includes. */
  readonly end: number
  /** The root `seq` it reaches. */
  readonly seq: number
  readonly tone: Tone
}

/**
 * Remembers the status after each root event, so a growing run is only folded once. Between two
 * steps nothing is active and the stored status is `waiting`, although the run is on its way.
 */
export function createStatusReader(wizard: AnyWizardDefinition) {
  const statuses = new Map<number, string>()
  let last: ReplayState | undefined
  let first = Number.POSITIVE_INFINITY
  return (window: ReplayWindow): ReadonlyMap<number, string> => {
    // A window that attaches to a run already under way can reach further back than before.
    const isEarlier = window.base.seq < first
    if (last === undefined || isEarlier || last.seq < window.base.seq || last.seq > window.latest)
      last = window.base
    first = Math.min(first, window.base.seq)
    statuses.set(last.seq, statusOf(last))
    for (const event of window.events) {
      if (event.seq <= last.seq) continue
      last = replay(wizard, [event], { from: last })
      statuses.set(event.seq, statusOf(last))
    }
    return statuses
  }
}

const statusOf = ({ status, active }: ReplayState): string =>
  status === 'waiting' && active.length === 0 ? 'running' : status

/** Bookkeeping that begins something new, so it belongs to the moment after it. */
function opensNext(event: RunEvent): boolean {
  if (event.type === 'transition.started') return ['next', 'go', 'back'].includes(event.cause)
  return event.type === 'timer.fired' || event.type === 'event.received'
}

/** Split `events` (root and child events in the order they happened) into moments. */
export function readMoments(
  events: readonly RunEvent[],
  window: ReplayWindow,
  statuses: ReadonlyMap<number, string>,
): readonly Moment[] {
  const { base, latest } = window
  const isRoot = (event: RunEvent) => event.path.length === 0
  // The base already includes everything up to its own last event, child events too.
  const from = events.reduce(
    (count, event, at) => (isRoot(event) && event.seq <= base.seq ? at + 1 : count),
    0,
  )
  let last: { event?: RunEvent; end: number; seq: number } = { end: from, seq: base.seq }
  const starts = [last]
  let isComplete = false
  events.slice(from).forEach((event, offset) => {
    if (isRoot(event) && event.seq > latest) return
    const end = from + offset + 1
    const seq = isRoot(event) ? event.seq : last.seq
    const isSame = continues(event, last.event)
    if (isTelling(event) && !isSame) {
      last = { event, end, seq }
      starts.push(last)
      isComplete = false
      return
    }
    isComplete = !isSame && (isComplete || opensNext(event))
    if (isComplete) return
    last.end = end
    last.seq = seq
  })
  return starts.map((moment) => ({
    ...moment,
    tone:
      moment.event !== undefined && isFailure(moment.event)
        ? 'failed'
        : toneOf(statuses.get(moment.seq) ?? 'idle'),
  }))
}

/** The run as it was at a moment, with its child runs. */
export function snapshotAt(
  moment: Moment,
  wizard: AnyWizardDefinition,
  window: ReplayWindow,
  events: readonly RunEvent[],
): SnapshotLike {
  return withChildren(wizard, stateAt(window, wizard, moment.seq), events.slice(0, moment.end))
}
