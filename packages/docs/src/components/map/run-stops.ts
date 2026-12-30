/** Read a live run as one state per stop, in words a person can act on. */
import type { AnyWizardDefinition, Run } from '@openwizard/core'
import { runAt } from '../playground/child-path'

export type StopKind =
  | 'idle'
  | 'running'
  | 'waiting'
  | 'retrying'
  | 'done'
  | 'failed'
  | 'skipped'
  | 'undone'

export interface StopState {
  readonly kind: StopKind
  readonly text: string
  /** The run went on from here. A branch that was never taken leads nowhere. */
  readonly left?: true
}

export type StopStates = ReadonlyMap<string, StopState>

export const stopKey = (path: readonly string[], id: string) => JSON.stringify([...path, id])

const IDLE: StopState = { kind: 'idle', text: '' }

type Live = Run<AnyWizardDefinition>
type Wait = ReturnType<Live['waitingFor']>[number]

function waitText(wait: Wait): string {
  if (wait.kind === 'view') return 'Waiting for the form'
  if (wait.kind === 'event') return `Waiting for ${wait.events.join(' or ')}`
  return 'Sleeping'
}

/** Skip reasons that stop the line instead of passing the run on. */
const DEAD_ENDS: ReadonlySet<string | undefined> = new Set(['not-taken', 'needs-skipped'])

function stateOf(run: Live, id: string, wait: Wait | 'child' | undefined): StopState {
  const record = run.getState().steps[id]
  if (!record) return IDLE
  switch (record.status) {
    case 'active':
      if (wait === 'child') return { kind: 'waiting', text: 'Waiting inside' }
      if (wait) return { kind: 'waiting', text: waitText(wait) }
      if (record.retryAt !== undefined)
        return { kind: 'retrying', text: `Attempt ${record.attempt} failed, trying again` }
      return {
        kind: 'running',
        text: record.attempt > 1 ? `Running, attempt ${record.attempt}` : 'Running',
      }
    case 'done':
      return {
        kind: 'done',
        left: true,
        text: record.attempt > 1 ? `Done on attempt ${record.attempt}` : 'Done',
      }
    case 'failed':
      return { kind: 'failed', text: record.error?.message ?? 'Failed', left: true }
    case 'skipped':
    case 'cancelled':
      return {
        kind: 'skipped',
        text: record.skipReason === 'timeout' ? 'Timed out' : 'Skipped',
        ...(DEAD_ENDS.has(record.skipReason) ? {} : { left: true }),
      }
    case 'compensating':
      return { kind: 'running', text: 'Undoing' }
    case 'compensated':
      return { kind: 'undone', text: 'Undone', left: true }
    default:
      return IDLE
  }
}

export function readStops(root: Live): StopStates {
  const stops = new Map<string, StopState>()
  const waits = new Map<string, Wait | 'child'>()
  for (const wait of root.waitingFor()) {
    waits.set(stopKey(wait.path, wait.step), wait)
    for (const [depth, id] of wait.path.entries())
      waits.set(stopKey(wait.path.slice(0, depth), id), 'child')
  }
  const visit = (run: Live, path: readonly string[]) => {
    const { steps } = run.getState()
    for (const [id, record] of Object.entries(steps)) {
      const key = stopKey(path, id)
      stops.set(key, stateOf(run, id, waits.get(key)))
      // A mapped child has one run per item, and the map draws the child wizard once.
      if (record.kind !== 'child' || record.each || record.status === 'idle') continue
      try {
        visit(runAt(run, [id]), [...path, id])
      } catch {
        // The child was skipped, so it never had a run.
      }
    }
  }
  visit(root, [])
  return stops
}

/** Whether the run has already gone from one stop to the other. */
export function isTravelled(states: StopStates, from: string, to: string): boolean {
  const next = states.get(to)
  if (!states.get(from)?.left || !next || next.kind === 'idle') return false
  return next.kind !== 'skipped' || next.left === true
}
