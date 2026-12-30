/** Turn run events into sentences a person can follow, and leave out what the map already shows. */
import type { RunEvent } from '@openwizard/core'
import { formatTrace, traceLine } from '@openwizard/core/inspect'

export interface Sentence {
  /** Title of the step the sentence starts with. */
  readonly subject?: string
  readonly text: string
  /** A step's output or the result of the run. */
  readonly value?: unknown
  /** Set when the sentence is news about the whole run, so it stands out in the story. */
  readonly tone?: 'waiting' | 'failed' | 'done' | 'dead'
}

interface Told {
  readonly event: RunEvent
  /** The event's step by its name on the map. */
  readonly subject: string
  readonly titleOf: (step: string) => string
  /** Set while the step waits, for example `Waiting for order.paid`. */
  readonly waiting: string | undefined
}

/** Each of these repeats the sentence before or after it. */
const REPEATED: ReadonlySet<RunEvent['type']> = new Set<RunEvent['type']>([
  'child.summary',
  'context.changed',
  'input.changed',
  'step.compensationStarted',
  'step.eachChildSummary',
  'step.guardEvaluated',
  'step.retryScheduled',
  'step.runSucceeded',
  'step.validated',
  'transition.committed',
])

const listed = new Intl.ListFormat('en-GB')
/** The step an event is about, by its id. */
export function stepOf(event: RunEvent): string | undefined {
  if (event.type === 'event.delivered') return event.to
  if (event.type === 'run.compensating') return event.plan[0]
  return 'step' in event && typeof event.step === 'string' ? event.step : undefined
}

const withReason = (text: string, reason: string | undefined) =>
  reason ? `${text}: ${reason}` : text
const sentenceCase = (text: string) => text.charAt(0).toUpperCase() + text.slice(1)
const midSentence = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

export function tell({ event, subject, titleOf, waiting }: Told): Sentence | null {
  if (REPEATED.has(event.type) || formatTrace([event]) === '') return null
  switch (event.type) {
    case 'run.started':
      return event.path.length > 0 ? null : { text: 'The run started' }
    case 'run.done':
      return event.path.length > 0
        ? null
        : { text: 'The run finished', value: event.output, tone: 'done' }
    case 'run.failed':
      return { text: withReason('The run failed', event.error.message), tone: 'failed' }
    case 'run.halted':
      return { text: 'The run stopped here. It can try this step again', tone: 'failed' }
    case 'run.cancelled':
      return { text: withReason('The run was cancelled', event.reason), tone: 'failed' }
    case 'run.compensating':
      return { text: `Undoing ${listed.format(event.plan.map(titleOf))}` }
    case 'run.compensated':
      return event.failures.length === 0
        ? { text: 'Everything is undone, and the run is over' }
        : { text: `Could not undo ${listed.format(event.failures.map(titleOf))}` }
    case 'run.resumed':
      return { text: 'A new process picked up the snapshot' }
    case 'step.entered':
      return waiting ? { subject, text: `is ${midSentence(waiting)}`, tone: 'waiting' } : null
    case 'step.runStarted':
      return { subject, text: event.attempt > 1 ? `started attempt ${event.attempt}` : 'started' }
    case 'step.runFailed':
      return event.willRetry
        ? { subject, text: `failed and will try again: ${event.error.message}` }
        : null
    case 'step.done':
      return { subject, text: 'finished', value: event.output }
    case 'step.failed':
      return { subject, text: withReason('failed', event.error.message), tone: 'failed' }
    case 'step.compensated':
      return { subject, text: 'was undone' }
    case 'step.skipped':
      return { subject, text: event.reason === 'timeout' ? 'ran out of time' : 'was skipped' }
    case 'event.delivered':
      return { subject, text: `received ${event.event}` }
    case 'event.buffered':
      return { text: `${event.event} came early, so the run keeps it for later` }
    case 'event.rejected': {
      const issues = event.issues.map(({ message }) => message).join('. ')
      return { text: withReason(`The run refused ${event.event}`, issues) }
    }
    case 'event.dropped':
      return {
        text:
          event.reason === 'correlation'
            ? `${event.event} belongs to another run, so this one ignored it`
            : `The run ignored ${event.event} (${event.reason})`,
      }
    case 'child.started':
      return { subject, text: 'started a run of its own' }
    default: {
      const { step, text } = traceLine(event)
      const about = step !== '' && text.startsWith(`${step} `)
      return about ? { subject, text: text.slice(step.length + 1) } : { text: sentenceCase(text) }
    }
  }
}
