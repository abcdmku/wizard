/** Steps through the moments of a case or a route, by hand or at a steady pace. */
import type { Moment } from '../recorder'
import { prefersStill } from './dom'
import { settings } from './settings'

/** A pace the eye can follow at normal speed. A long case hurries, so nobody waits for minutes. */
const MOMENT_MS = 260
const LONGEST_MS = 12_000

export interface Player {
  readonly moments: readonly Moment[]
  /** How many moments have happened. */
  readonly position: number
  readonly isPlaying: boolean
  /** Take other moments. They start at the end, or from the beginning when they should play. */
  load(moments: readonly Moment[], play: boolean): void
  seek(position: number): void
  toggle(): void
  stop(): void
}

export function createPlayer(onMove: () => void): Player {
  let moments: readonly Moment[] = []
  let position = 0
  let timer: ReturnType<typeof setTimeout> | undefined

  const stop = () => {
    clearTimeout(timer)
    timer = undefined
  }
  const next = () => {
    position++
    if (position >= moments.length) stop()
    else schedule()
    onMove()
  }
  const schedule = () => {
    const pace = Math.min(MOMENT_MS, LONGEST_MS / moments.length)
    timer = setTimeout(next, pace / settings().speed)
  }
  const play = () => {
    if (!moments.length) return
    if (position >= moments.length) position = 0
    stop()
    schedule()
  }

  return {
    get moments() {
      return moments
    },
    get position() {
      return position
    },
    get isPlaying() {
      return timer !== undefined
    },
    load(next, shouldPlay) {
      stop()
      moments = next
      position = next.length
      if (shouldPlay && !prefersStill()) play()
    },
    seek(to) {
      stop()
      position = Math.max(0, Math.min(moments.length, to))
      onMove()
    },
    toggle() {
      if (timer === undefined) play()
      else stop()
      onMove()
    },
    stop,
  }
}

/** A route has no clock and no log, so each of its steps is a moment. */
export function momentsOfRoute(
  steps: readonly string[],
  titles: ReadonlyMap<string, string>,
  outcomes: ReadonlyMap<string, string>,
): Moment[] {
  return steps.map((step, i) => {
    const outcome = outcomes.get(step)
    const name = titles.get(step) ?? step
    return {
      at: String(i + 1),
      text: outcome ? `${name}: ${outcome}` : name,
      changes: [{ stop: step, kind: 'lit' }],
    }
  })
}
