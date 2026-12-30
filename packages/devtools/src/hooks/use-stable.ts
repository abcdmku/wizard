import { useRef } from 'react'

/** Keeps the same object while its contents are the same, so nothing that reads it runs again. */
export function useStable<T>(value: T): T {
  const last = useRef(value)
  if (last.current !== value && JSON.stringify(last.current) !== JSON.stringify(value))
    last.current = value
  return last.current
}
