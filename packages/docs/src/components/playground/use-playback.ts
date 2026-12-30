/** Plays recorded moments at a pace a person can read. */
import { useCallback, useEffect, useState } from 'react'
import type { Moment } from './recorder'

/** Longer recordings play faster, down to about a third of the pace. */
function pace(moment: Moment, total: number, speed: number): number {
  const rest = moment.sentence.tone ? 1500 : 560
  return (rest * Math.min(1, Math.max(0.35, 30 / total))) / speed
}

export interface Playback {
  readonly position: number
  readonly moment: Moment | undefined
  readonly isPlaying: boolean
  readonly isAtEnd: boolean
  readonly play: (from?: number) => void
  /** Stop at a moment. */
  readonly show: (position: number) => void
}

export function usePlayback(
  moments: readonly Moment[],
  recording: number,
  speed: number,
): Playback {
  const [state, setState] = useState({ recording, position: 0, isPlaying: true })
  // A new recording starts from its first moment, in the same render that shows it.
  if (state.recording !== recording) setState({ recording, position: 0, isPlaying: true })

  const last = Math.max(0, moments.length - 1)
  const position = Math.min(state.position, last)
  const moment = moments[position]
  const hasNext = position < last
  const wait = moment ? pace(moment, moments.length, speed) : 0

  useEffect(() => {
    if (!state.isPlaying || !hasNext) return
    const timer = setTimeout(
      () => setState((current) => ({ ...current, position: position + 1 })),
      wait,
    )
    return () => clearTimeout(timer)
  }, [state.isPlaying, hasNext, position, wait])

  const play = useCallback(
    (from?: number) =>
      setState((current) => ({
        ...current,
        position: from ?? current.position,
        isPlaying: true,
      })),
    [],
  )
  const show = useCallback(
    (next: number) => setState((current) => ({ ...current, position: next, isPlaying: false })),
    [],
  )
  return { position, moment, isPlaying: state.isPlaying, isAtEnd: !hasNext, play, show }
}
