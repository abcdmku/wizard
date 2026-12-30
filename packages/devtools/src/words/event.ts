/** Which events tell the story of a run, and the sentence for each one. */

import type { RunEvent } from '@openwizard/core'
import { formatTrace, traceLine } from '@openwizard/core/inspect'

/**
 * Events another line already covers: a step that entered has started its first attempt, a
 * step that is done has succeeded, a failed attempt says it will retry, and a child run reports its
 * own events.
 */
const IMPLIED: ReadonlySet<RunEvent['type']> = new Set<RunEvent['type']>([
  'child.summary',
  'step.eachChildSummary',
  'step.eachRetryScheduled',
  'step.retryScheduled',
  'step.runSucceeded',
  'step.validated',
])

const known = new WeakMap<RunEvent, boolean>()

/** Whether an event changes something a reader would notice. */
export function isTelling(event: RunEvent): boolean {
  let telling = known.get(event)
  if (telling === undefined) {
    telling = readTelling(event)
    known.set(event, telling)
  }
  return telling
}

function readTelling(event: RunEvent): boolean {
  if (IMPLIED.has(event.type)) return false
  if (event.type === 'transition.committed') return event.direction === 'back'
  if (event.type === 'step.runStarted') return event.attempt > 1 || event.resumed === true
  // `formatTrace` leaves the bookkeeping of the machine out.
  return formatTrace([event]) !== ''
}

/**
 * Edits of the same form in a row read as one, and so do a last failed attempt and its step, or an
 * item and the progress it makes.
 */
export function continues(event: RunEvent, previous: RunEvent | undefined): boolean {
  if (previous === undefined || event.path.join('/') !== previous.path.join('/')) return false
  if (event.type === 'input.changed')
    return previous.type === 'input.changed' && event.step === previous.step
  if (event.type === 'step.progress')
    return (
      (previous.type === 'step.done' || previous.type.startsWith('step.eachItem')) &&
      'step' in previous &&
      previous.step === event.step
    )
  return (
    event.type === 'step.failed' &&
    (previous.type === 'step.runFailed' || previous.type === 'step.eachItemFailed') &&
    event.step === previous.step
  )
}

export function eventSentence(event: RunEvent): string {
  switch (event.type) {
    case 'step.entered':
      return `${event.step} started`
    case 'step.done':
      return event.next === undefined
        ? `${event.step} done`
        : `${event.step} done, next is ${[event.next].flat().join(' and ')}`
    case 'step.progress':
      return `${event.step} progress ${JSON.stringify(event.value)}`
    case 'transition.committed':
      return event.to === null
        ? `left ${event.from ?? 'the start'}`
        : `moved ${event.direction === 'back' ? 'back ' : ''}to ${event.to}`
    default:
      return traceLine(event).text
  }
}

/** Something went wrong here, even if the run recovered. */
export function isFailure(event: RunEvent): boolean {
  return /^(step|run|event|persist)\..*(failed|Failed|halted)$/.test(event.type)
}
