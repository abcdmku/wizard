/** Durations and clock times in the words the panel uses. */

const SECOND = 1_000
const MINUTE = 60 * SECOND
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR
/** Below this a clock is a virtual one, such as the test scheduler. It has no time of day. */
const WALL_CLOCK_MIN = 1e12

export const isWallClock = (at: number): boolean => at >= WALL_CLOCK_MIN

/** `820 ms`, `1.2 s`, `2 min 5 s`, `3 h 4 min`, `2 days`. */
export function duration(ms: number): string {
  if (ms < SECOND) return `${Math.max(0, Math.round(ms))} ms`
  if (ms < 10 * SECOND) return `${Math.round(ms / 100) / 10} s`
  if (ms < MINUTE) return `${Math.round(ms / SECOND)} s`
  if (ms < HOUR) return pair(ms, MINUTE, 'min', SECOND, 's')
  if (ms < 2 * DAY) return pair(ms, HOUR, 'h', MINUTE, 'min')
  return `${Math.round(ms / DAY)} days`
}

function pair(ms: number, big: number, bigUnit: string, small: number, smallUnit: string): string {
  const whole = Math.floor(ms / big)
  const rest = Math.floor((ms % big) / small)
  return rest === 0 ? `${whole} ${bigUnit}` : `${whole} ${bigUnit} ${rest} ${smallUnit}`
}

/**
 * How far away a stored time is: `in 1 min 43 s` while `now` is known, else the time of day.
 * A virtual clock has neither, so the result is `undefined`.
 */
export function until(at: number, now: number | undefined): string | undefined {
  if (!isWallClock(at)) return undefined
  if (now === undefined) return `at ${new Date(at).toTimeString().slice(0, 8)}`
  return at > now ? `in ${duration(Math.ceil((at - now) / SECOND) * SECOND)}` : 'now'
}
