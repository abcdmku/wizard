/** The history of a run as one thin line, in the colour the run had at each moment. */

import { type ReactElement, useMemo } from 'react'
import type { Moment } from './moments'
import type { History } from './use-history'

/** Beyond this, neighbours of the same colour share one segment. */
const MAX_SEGMENTS = 240
/** Width of the handle in pixels, also set in `timeline.css`. Its centre marks the moment. */
const HANDLE = 6

export function Scrubber({
  history,
  text,
}: {
  readonly history: History
  /** The moment on show, in words. */
  readonly text: string
}): ReactElement {
  const { moments, index, go } = history
  const last = moments.length - 1
  const at = last === 0 ? 0 : index / last
  return (
    <div className="owd-scrubber">
      <Segments moments={moments} />
      {at < 1 && (
        <div
          className="owd-ahead"
          style={{ left: `calc(${HANDLE / 2}px + (100% - ${HANDLE}px) * ${at})` }}
        />
      )}
      <input
        type="range"
        min={0}
        max={Math.max(1, last)}
        value={index}
        disabled={last === 0}
        onChange={(event) => go(Number(event.target.value))}
        aria-label="Timeline"
        aria-valuetext={text}
      />
    </div>
  )
}

interface Segment {
  readonly tone: Moment['tone']
  readonly size: number
}

function Segments({ moments }: { readonly moments: readonly Moment[] }): ReactElement {
  const segments = useMemo(() => segmentsOf(moments), [moments])
  return (
    <div
      className="owd-segments"
      style={{ gap: `min(2px, ${20 / moments.length}%)` }}
      aria-hidden="true"
    >
      {segments.map(({ tone, size }, position) => (
        <span
          // biome-ignore lint/suspicious/noArrayIndexKey: segments have no identity but their place
          key={position}
          data-tone={tone}
          style={{ flex: flexOf(size, position === 0, position === segments.length - 1) }}
        />
      ))}
    </div>
  )
}

function segmentsOf(moments: readonly Moment[]): readonly Segment[] {
  if (moments.length <= MAX_SEGMENTS) return moments.map(({ tone }) => ({ tone, size: 1 }))
  const segments: { tone: Moment['tone']; size: number }[] = []
  for (const { tone } of moments) {
    const last = segments.at(-1)
    if (last?.tone === tone) last.size += 1
    else segments.push({ tone, size: 1 })
  }
  return segments
}

/** The handle stops half its width from each end, so the outer segments are half a step plus that. */
function flexOf(size: number, isFirst: boolean, isLast: boolean): string {
  if (isFirst && isLast) return '1'
  const ends = Number(isFirst) + Number(isLast)
  return `${size - ends / 2} 1 ${(ends * HANDLE) / 2}px`
}
