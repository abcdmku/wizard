/** Where a moment of the run sits on the time bars, from 0 to 1. */

import type { StepStatusMap } from '../types'
import { isAlive, type StopState } from '../words/step'

export type TimeScale = (at: number) => number

/** The part of the track a run that waits has used. The wait itself stays open to the right. */
const BEFORE_WAIT = 0.78

/** 1, 2, 5, 10, 20 and so on, so the bars of a running step grow without the others moving. */
function roundUp(ms: number): number {
  const power = 10 ** Math.floor(Math.log10(ms))
  return ([1, 2, 5].find((step) => step * power >= ms) ?? 10) * power
}

/**
 * A run that waits can do so for days. Its last event ends the scale, so the steps before the
 * wait keep their size however long it takes.
 */
export function timeScale(
  statuses: StepStatusMap,
  states: ReadonlyMap<string, StopState>,
  now: number | undefined,
): TimeScale | undefined {
  const times = Object.values(statuses).flatMap(({ enteredAt, endedAt }) =>
    enteredAt === undefined ? [] : [enteredAt, endedAt ?? enteredAt],
  )
  if (times.length === 0) return undefined
  const start = Math.min(...times)
  const last = Math.max(...times)
  const alive = [...states.values()].filter(isAlive)
  const isWaiting = alive.length > 0 && alive.every((state) => state === 'waiting')
  const isWorking = alive.length > 0 && !isWaiting
  const length = isWorking
    ? roundUp(Math.max(1, Math.max(now ?? last, last) - start))
    : last - start
  // A virtual clock stands still, so there is nothing to compare.
  if (!isWaiting && length <= 0) return undefined
  const room = isWaiting ? BEFORE_WAIT : 1
  return (at) => (length <= 0 ? 0 : Math.min(1, Math.max(0, ((at - start) / length) * room)))
}
