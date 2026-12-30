import type { ReactElement } from 'react'
import type { StopState } from '../words/step'

export const RADIUS = 7

const GLYPHS: Readonly<Partial<Record<StopState, string>>> = {
  done: 'M-3 .2L-1 2.2L3 -2',
  failed: 'M-2.2 -2.2L2.2 2.2M2.2 -2.2L-2.2 2.2',
  running: 'M0 -7A7 7 0 0 1 7 0',
  retrying: 'M0 -7A7 7 0 0 1 7 0',
  waiting: 'M0 -3V.3L2 1.8',
  skipped: 'M-2.6 0H2.6',
  undone: 'M2.8 0H-2.8M-.8 -2.2L-3 0L-.8 2.2',
}

/** A stop of the map, around the origin. */
export function Stop({ state }: { readonly state: StopState | undefined }): ReactElement {
  const glyph = state && GLYPHS[state]
  return (
    <>
      <circle r={RADIUS} />
      {glyph && <path d={glyph} />}
    </>
  )
}

/** The same stop beside a line of text. */
export function StateIcon({ state }: { readonly state: StopState }): ReactElement {
  return (
    <svg className="owd-state owd-stop" data-state={state} viewBox="-8 -8 16 16" aria-hidden="true">
      <Stop state={state} />
    </svg>
  )
}
