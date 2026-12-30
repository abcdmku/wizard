/** Reads the events of one run as changes on its map. */
import type { RunEvent } from '@openwizard/core'
import { stopKey, trackKey } from './explorer/keys'
import type { Change, StopChange } from './recorder'

const list = (next: unknown): string[] =>
  next === undefined ? [] : Array.isArray(next) ? next.map(String) : [String(next)]

export function changeReader(): (event: RunEvent) => Change[] {
  const attempts = new Map<string, number>()
  const leaving = new Map<string, string>()
  return (event) => {
    const at = (step: unknown) => stopKey(event.path, String(step))
    const show = (step: unknown, change: Omit<StopChange, 'stop'>): Change[] => [
      { stop: at(step), ...change },
    ]
    const tracks = (from: unknown, next: unknown): Change[] =>
      list(next).map((to) => ({ track: trackKey(at(from), at(to)) }))
    switch (event.type) {
      case 'transition.started':
        if (event.from !== null) leaving.set(event.txId, at(event.from))
        return []
      case 'transition.phase': {
        const from = leaving.get(event.txId)
        if (from === undefined) return []
        return (event.targets ?? []).map((to) => ({ track: trackKey(from, at(to)) }))
      }
      // A step can arrive long before the steps it needs are done. It starts when it is entered.
      case 'step.entered':
        attempts.delete(at(event.step))
        return show(event.step, { kind: 'running' })
      case 'step.runStarted':
        attempts.set(at(event.step), event.attempt)
        return show(event.step, {
          kind: 'running',
          attempt: event.attempt,
          ...(event.attempt === 1 && event.idempotencyKey
            ? { received: { 'Idempotency key': event.idempotencyKey } }
            : {}),
        })
      case 'step.runFailed':
        return event.willRetry
          ? show(event.step, {
              kind: 'retrying',
              attempt: event.attempt,
              error: event.error.message,
            })
          : []
      case 'step.eachStarted':
        return show(event.step, { kind: 'running', received: { Items: event.items } })
      case 'child.started':
        return show(event.step, { kind: 'running', received: { Context: event.context } })
      case 'event.delivered':
        return show(event.to, {
          kind: 'running',
          received: { [`Event ${String(event.event)}`]: event.payload },
        })
      case 'step.validated':
        return show(event.step, { kind: 'running', returned: { value: event.output } })
      case 'step.done': {
        const attempt = attempts.get(at(event.step))
        return [
          ...show(event.step, {
            kind: 'done',
            returned: { value: event.output },
            ...(attempt ? { attempt } : {}),
            ...(event.next === undefined ? {} : { to: list(event.next).map(at) }),
          }),
          ...tracks(event.step, event.next),
        ]
      }
      // A form is finished when the run leaves it.
      case 'step.exited':
        return show(event.step, { kind: 'done' })
      case 'step.failed':
        return show(event.step, { kind: 'failed', error: event.error.message })
      case 'step.skipped':
        return [
          ...show(event.step, {
            kind: 'skipped',
            reason: event.reason ?? 'when',
            ...(event.error ? { error: event.error.message } : {}),
          }),
          ...tracks(event.step, event.next),
        ]
      case 'step.cancelled':
        return show(event.step, { kind: 'skipped', reason: 'cancelled' })
      case 'step.compensationStarted':
        return show(event.step, { kind: 'running', reason: 'undoing' })
      case 'step.compensated':
        return show(event.step, { kind: 'undone' })
      default:
        return []
    }
  }
}
