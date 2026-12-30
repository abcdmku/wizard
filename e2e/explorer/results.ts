/** Results of this visit. Views hear about changes once per frame, however fast the cases are. */
import type { Moment } from '../recorder'
import type { Run } from '../types'

export interface Outcome {
  readonly state: 'queued' | 'running' | 'passed' | 'failed'
  /** What the case returned, or the error. */
  readonly text: string
  readonly ms: number
  readonly moments: readonly Moment[]
  /** Filled in when the reader repeats a case to find out whether it is flaky. */
  readonly tries?: { readonly passed: number; readonly failed: number; readonly total: number }
}

const outcomes = new Map<Run, Outcome>()
const listeners = new Set<(changed: ReadonlySet<Run>) => void>()
let changed = new Set<Run>()
let frame = 0

export const outcomeOf = (item: Run) => outcomes.get(item)

export const isSettled = (outcome: Outcome | undefined) =>
  outcome?.state === 'passed' || outcome?.state === 'failed'

function flush() {
  frame = 0
  const batch = changed
  changed = new Set()
  for (const listener of [...listeners]) listener(batch)
}

/** Tell the views, with the next frame, that something they show is different. */
export function announce(item?: Run) {
  if (item) changed.add(item)
  if (!frame) frame = requestAnimationFrame(flush)
}

export function setOutcome(item: Run, outcome: Outcome | undefined) {
  if (outcome) outcomes.set(item, outcome)
  else outcomes.delete(item)
  announce(item)
}

/** Listen until the view that asked is left. */
export function onResults(listener: (changed: ReadonlySet<Run>) => void): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export interface Tally {
  readonly passed: number
  readonly failed: number
  readonly busy: number
  readonly idle: number
  readonly total: number
  readonly ms: number
}

export function tally(items: readonly Run[]): Tally {
  let passed = 0
  let failed = 0
  let busy = 0
  let ms = 0
  for (const item of items) {
    const outcome = outcomes.get(item)
    if (!outcome) continue
    if (outcome.state === 'passed') passed++
    else if (outcome.state === 'failed') failed++
    else busy++
    ms += outcome.ms
  }
  const total = items.length
  return { passed, failed, busy, ms, total, idle: total - passed - failed - busy }
}

type Phase = 'idle' | 'running' | 'done' | 'failed'

/** A failure shows at once, even while the other cases are still running. */
export function phaseOf({ failed, busy, passed, total }: Tally): Phase {
  if (failed) return 'failed'
  if (busy) return 'running'
  return total && passed === total ? 'done' : 'idle'
}
