/** Where the timeline stands: following the run, or holding an earlier moment of it. */

import type { RunEvent } from '@openwizard/core'
import { useCallback, useEffect, useMemo, useState } from 'react'
import { type EventBuffer, useBufferedEvents } from '../events/event-buffer'
import type { RunSource, SnapshotLike } from '../types'
import { createStatusReader, type Moment, readMoments, snapshotAt } from './moments'
import { type ReplayWindowStore, useWindowSnapshot } from './replay-window'

export interface History {
  readonly moments: readonly Moment[]
  /** Index of the moment on show. The last one is where the run is now. */
  readonly index: number
  /** The run as it was then. `null` while the timeline follows the run. */
  readonly past: SnapshotLike | null
  /** The earliest `seq` it can show. Above 0, the beginning of the run is missing. */
  readonly from: number
  /** Every event it can show, with the bookkeeping. */
  readonly events: readonly RunEvent[]
  /** The time of the first event, which the others are measured from. */
  readonly origin: number | undefined
  readonly isPlaying: boolean
  readonly go: (index: number) => void
  readonly goTo: (event: RunEvent) => void
  readonly goLive: () => void
  readonly togglePlay: () => void
}

/** A replay takes about this long, whatever the number of moments. */
const PLAY_MS = 9_000

/** A moment held by its event, because old events can drop out of the buffer and shift indexes. */
interface Held {
  readonly event: RunEvent | undefined
}

export function useHistory(run: RunSource, buffer: EventBuffer, store: ReplayWindowStore): History {
  const events = useBufferedEvents(buffer)
  const window = useWindowSnapshot(store)
  const [held, setHeld] = useState<Held | null>(null)
  const [isPlaying, setPlaying] = useState(false)
  const readStatuses = useMemo(() => createStatusReader(run.wizard), [run])
  const moments = useMemo(
    () => readMoments(events, window, readStatuses(window)),
    [events, window, readStatuses],
  )
  const last = moments.length - 1
  const index =
    held === null
      ? last
      : Math.max(
          0,
          moments.findIndex((moment) => moment.event === held.event),
        )
  const moment = held === null ? undefined : moments[index]
  const past = useMemo(
    () => (moment === undefined ? null : snapshotAt(moment, run.wizard, window, events)),
    [moment, run, window, events],
  )

  const show = useCallback(
    (next: number) => {
      const target = moments[Math.max(0, next)]
      setHeld(next >= last || target === undefined ? null : { event: target.event })
    },
    [moments, last],
  )
  const go = useCallback(
    (next: number) => {
      setPlaying(false)
      show(next)
    },
    [show],
  )
  const start = moments[0]?.end ?? 0
  const known = useMemo(() => events.slice(start), [events, start])
  const goTo = useCallback(
    (event: RunEvent) => {
      const at = events.indexOf(event)
      go(moments.findIndex(({ end }) => end > at))
    },
    [events, moments, go],
  )
  const goLive = useCallback(() => {
    setPlaying(false)
    setHeld(null)
  }, [])
  const togglePlay = useCallback(() => {
    if (!isPlaying && held === null) show(0)
    setPlaying(!isPlaying)
  }, [isPlaying, held, show])

  useEffect(() => {
    if (!isPlaying) return
    if (held === null) {
      setPlaying(false)
      return
    }
    const wait = Math.min(450, Math.max(50, PLAY_MS / Math.max(1, last)))
    const timer = setTimeout(() => show(index + 1), wait)
    return () => clearTimeout(timer)
  }, [isPlaying, held, index, last, show])

  return {
    moments,
    index,
    past,
    from: window.base.seq,
    events: known,
    origin: moments[1]?.event?.at,
    isPlaying,
    go,
    goTo,
    goLive,
    togglePlay,
  }
}
