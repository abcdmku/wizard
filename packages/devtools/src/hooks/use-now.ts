import { useEffect, useState } from 'react'

/**
 * The time of day, once a second while something counts down. `undefined` until it is needed.
 * It is read again when `state` changes, so a deadline that just began does not look too long.
 */
export function useNow(isCounting: boolean, state?: unknown): number | undefined {
  const [now, setNow] = useState<number>()
  // biome-ignore lint/correctness/useExhaustiveDependencies: a new state reads the clock again
  useEffect(() => {
    if (!isCounting) return
    const tick = () => setNow(Date.now())
    tick()
    const timer = setInterval(tick, 1_000)
    return () => clearInterval(timer)
  }, [isCounting, state])
  return isCounting ? now : undefined
}
