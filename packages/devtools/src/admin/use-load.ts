import { useCallback, useEffect, useState } from 'react'
import { reasonOf } from './connection'

export interface Loaded<T> {
  /** Kept while it loads again, so nothing on the page moves. */
  readonly data: T | undefined
  readonly problem: string | undefined
  readonly isLoading: boolean
  readonly reload: () => void
  /** Put a known answer in place without asking again. */
  readonly replace: (change: (data: T) => T) => void
}

interface State<T> {
  readonly key: string
  readonly data?: T
  readonly problem?: string
  readonly isLoading: boolean
}

/** Runs `load` when `key` changes, and again on `reload`. An answer to an older key is dropped. */
export function useLoad<T>(key: string, load: (signal: AbortSignal) => Promise<T>): Loaded<T> {
  const [state, setState] = useState<State<T>>({ key, isLoading: true })
  const [turn, setTurn] = useState(0)
  // biome-ignore lint/correctness/useExhaustiveDependencies: `key` stands for all `load` reads
  useEffect(() => {
    const controller = new AbortController()
    const { signal } = controller
    setState((old) => ({ ...(old.key === key ? old : {}), key, isLoading: true }))
    load(signal).then(
      (data) => {
        if (!signal.aborted) setState({ key, data, isLoading: false })
      },
      (error: unknown) => {
        if (signal.aborted) return
        setState((old) => ({ ...old, key, problem: reasonOf(error), isLoading: false }))
      },
    )
    return () => controller.abort()
  }, [key, turn])
  const reload = useCallback(() => setTurn((old) => old + 1), [])
  const replace = useCallback(
    (change: (data: T) => T) =>
      setState((old) => (old.data === undefined ? old : { ...old, data: change(old.data) })),
    [],
  )
  const isCurrent = state.key === key
  return {
    data: isCurrent ? state.data : undefined,
    problem: isCurrent ? state.problem : undefined,
    isLoading: !isCurrent || state.isLoading,
    reload,
    replace,
  }
}
