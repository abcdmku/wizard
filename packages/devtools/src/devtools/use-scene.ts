/** What the panel draws: the map's overlay and the sentence, for the present or the past. */

import type { Manifest } from '@openwizard/core/inspect'
import { useMemo } from 'react'
import { activeSteps, type Reading } from '../facts'
import { useNow } from '../hooks/use-now'
import { useSourceOverlay, useSourceSnapshot } from '../hooks/use-source'
import { readingOf } from '../inspector/StepInspector'
import { collectStatuses } from '../status'
import type { DevtoolsSource, SnapshotLike, StepStatusMap } from '../types'
import { type Redact, redactReading } from '../values/redact'
import { type Headline, headlineOf } from '../words/headline'
import { countsDown } from '../words/step'

export interface Scene {
  readonly reading: Reading
  readonly statuses: StepStatusMap
  /** The statuses of the present, also while the scene is an earlier one. */
  readonly latest: StepStatusMap
  readonly childPaths: readonly (readonly string[])[]
  readonly headline: Headline
  readonly now: number | undefined
}

/** `past` replaces the live state while the timeline shows an earlier moment. */
export function useScene(
  source: DevtoolsSource,
  graph: Manifest | undefined,
  redact: Redact | undefined,
  past: SnapshotLike | null = null,
): Scene {
  const snapshot = useSourceSnapshot(source)
  const live = useSourceOverlay(source)
  const { statuses, childPaths } = useMemo(
    () => (past === null ? live : collectStatuses(past)),
    [past, live],
  )
  const reading = useMemo(
    () => redactReading(past ?? readingOf(source, snapshot), redact),
    [past, source, snapshot, redact],
  )
  const isCounting = useMemo(
    () => past === null && activeSteps(reading, childPaths).some(({ step }) => countsDown(step)),
    [past, reading, childPaths],
  )
  const now = useNow(isCounting, snapshot)
  const headline = useMemo(
    () => headlineOf(reading, { graph, childPaths, now, isPast: past !== null }),
    [reading, graph, childPaths, now, past],
  )
  return { reading, statuses, latest: live.statuses, childPaths, headline, now }
}
