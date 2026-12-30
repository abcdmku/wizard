/** What a step is doing, as one state for the map and one sentence for the step panel. */

import type { ManifestStep } from '@openwizard/core/inspect'
import type { StepFacts } from '../facts'
import type { StepStatusInfo } from '../types'
import { listOf } from './list'
import { duration, isWallClock, until } from './time'

/** How a stop is drawn. */
export type StopState =
  | 'idle'
  | 'running'
  | 'waiting'
  | 'retrying'
  | 'done'
  | 'failed'
  | 'skipped'
  | 'undone'

export const waits = (node: ManifestStep | undefined): boolean =>
  node !== undefined &&
  (node.kind === 'view' || node.waitsFor !== undefined || node.sleep !== undefined)

export function stopState(info: StepStatusInfo, node: ManifestStep | undefined): StopState {
  switch (info.status) {
    case 'active':
      if (info.phase === 'retrying') return 'retrying'
      return info.phase === 'waiting' || (info.phase === undefined && waits(node))
        ? 'waiting'
        : 'running'
    case 'cancelled':
      return 'skipped'
    case 'compensating':
      return 'running'
    case 'compensated':
      return 'undone'
    default:
      return info.status
  }
}

export const isAlive = (state: StopState): boolean =>
  state === 'running' || state === 'waiting' || state === 'retrying'

/** What a step waits for, as the object of `Waiting for`. */
export function waitedFor(node: ManifestStep | undefined): string {
  const events = node?.waitsFor
  if (events === undefined) return 'input'
  return events.length > 3 ? `one of ${events.length} events` : listOf(events, 'or')
}

/** The words beside a stop. `info.note` wins when the source knows more than the status. */
export function stopText(info: StepStatusInfo, node: ManifestStep | undefined): string {
  if (info.note !== undefined) return info.note
  if (info.status === 'cancelled') return 'Cancelled'
  if (info.status === 'compensating') return 'Undoing'
  switch (stopState(info, node)) {
    case 'running':
      return 'Running'
    case 'retrying':
      return 'Trying again'
    case 'waiting':
      if (node?.child !== undefined) return 'Waiting inside'
      return node?.sleep === undefined ? `Waiting for ${waitedFor(node)}` : 'Sleeping'
    case 'done':
      return 'Done'
    case 'failed':
      return 'Failed'
    case 'skipped':
      return 'Skipped'
    case 'undone':
      return 'Undone'
    default:
      return ''
  }
}

/** A note for the map, when the stored record says more than its status does. */
export function noteOf(step: StepFacts): string | undefined {
  const { status, each, attempt } = step
  if (status === 'active' && each !== undefined && each.keys.length > 0)
    return `${each.done} of ${each.keys.length} done`
  if (status === 'active' && attempt > 1 && step.retryAt === undefined)
    return `Running, attempt ${attempt}`
  if (status === 'skipped' && step.skipReason === 'timeout') return 'Timed out'
  if (status !== 'done') return undefined
  const time = timeTaken(step)
  if (time !== undefined) return `Done in ${duration(time)}`
  return attempt > 1 ? `Done on attempt ${attempt}` : undefined
}

/** Milliseconds between entering and settling, when both are stored and at least one passed. */
function timeTaken({ enteredAt, endedAt }: StepFacts): number | undefined {
  if (enteredAt === undefined || endedAt === undefined || endedAt <= enteredAt) return undefined
  return endedAt - enteredAt
}

/** What an active step is doing, or what a person can do about it. */
export function activeSentence(step: StepFacts, node: ManifestStep | undefined): string {
  if (step.retryAt !== undefined || step.phase === 'retrying')
    return 'The last attempt failed. The next one starts on its own.'
  if (node?.sleep !== undefined) return 'It continues on its own when the time has passed.'
  if (step.kind === 'view') return 'Fill in the form and call run.next() to continue.'
  if (node?.waitsFor !== undefined) return `Send ${waitedFor(node)} to continue.`
  if (node?.each !== undefined) return 'Its items are at work.'
  if (node?.child !== undefined) return `The ${node.child.name} wizard is at work inside it.`
  return 'Its run function has not returned yet.'
}

/** What a step at work waits for, and until when. */
export function holdText(
  step: StepFacts,
  node: ManifestStep | undefined,
  now: number | undefined,
): string {
  if (step.status !== 'active') return ''
  if (step.retryAt !== undefined || step.phase === 'retrying') return 'The next attempt'
  const when = step.deadline === undefined ? undefined : until(step.deadline, now)
  if (node?.sleep !== undefined) return `Time to pass${when === undefined ? '' : `, wakes ${when}`}`
  if (step.kind === 'view') return 'The form'
  if (node?.waitsFor !== undefined)
    return `${waitedFor(node)}${when === undefined ? '' : `, times out ${when}`}`
  return node?.child === undefined ? '' : `The ${node.child.name} wizard`
}

/** `2 of 3, next in 4 s`, or how many items are done. */
export function attemptText(
  step: StepFacts,
  node: ManifestStep | undefined,
  now: number | undefined,
): string {
  if (step.attempt === 0) return ''
  if (step.each?.keys.length) return `${step.each.done} of ${step.each.keys.length} items done`
  const tries = node?.retry === undefined ? '' : ` of ${node.retry.retries + 1}`
  if (step.retryAt === undefined || step.status !== 'active') return `${step.attempt}${tries}`
  return `${step.attempt}${tries}, next ${until(step.retryAt, now) ?? 'soon'}`
}

/** `Took 3.9 s, from 13:42:07`. */
export function timeText(step: StepFacts, now: number | undefined): string {
  const { enteredAt, endedAt } = step
  if (enteredAt === undefined || !isWallClock(enteredAt)) return ''
  const from = `from ${new Date(enteredAt).toTimeString().slice(0, 8)}`
  if (endedAt !== undefined) return `${duration(endedAt - enteredAt)}, ${from}`
  return step.status === 'active' && now !== undefined
    ? `${duration(Math.max(0, now - enteredAt))} so far, ${from}`
    : `Started ${from.replace('from', 'at')}`
}

/** Whether a sentence about the step changes as time passes. */
export function countsDown(step: StepFacts | undefined): boolean {
  if (step?.status !== 'active') return false
  return isWallClock(step.retryAt ?? step.deadline ?? step.enteredAt ?? 0)
}

export function deadlineSentence(step: StepFacts, now: number | undefined): string | undefined {
  const when = step.deadline === undefined ? undefined : until(step.deadline, now)
  return when === undefined ? undefined : `It times out ${when}.`
}
