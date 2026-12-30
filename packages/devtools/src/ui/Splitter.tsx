import { type KeyboardEvent, type PointerEvent, type ReactElement, useRef } from 'react'

const KEY_STEP = 24
const TOWARDS: Readonly<Record<string, number>> = {
  ArrowRight: KEY_STEP,
  ArrowDown: KEY_STEP,
  ArrowLeft: -KEY_STEP,
  ArrowUp: -KEY_STEP,
}

/** An edge between two areas. Drag it, or focus it and press the arrow keys. */
export function Splitter({
  label,
  axis,
  percent,
  isReversed = false,
  measure,
  onSize,
}: {
  readonly label: string
  /** The direction it moves in. */
  readonly axis: 'x' | 'y'
  /** How much of the room the resized area takes. */
  readonly percent: number
  /** The resized area is after the edge, so it grows towards the start. */
  readonly isReversed?: boolean
  /** Pixels of the resized area now. */
  readonly measure: (edge: HTMLElement) => number
  readonly onSize: (pixels: number, edge: HTMLElement) => void
}): ReactElement {
  const start = useRef<{ readonly at: number; readonly size: number } | null>(null)
  const place = (event: PointerEvent) => (axis === 'x' ? event.clientX : event.clientY)
  const signed = (delta: number) => (isReversed ? -delta : delta)
  const stop = () => {
    start.current = null
  }
  return (
    // biome-ignore lint/a11y/useSemanticElements: an <hr> cannot be focused or dragged
    <div
      className="owd-splitter"
      data-axis={axis}
      role="separator"
      tabIndex={0}
      aria-label={label}
      title={label}
      aria-orientation={axis === 'x' ? 'vertical' : 'horizontal'}
      aria-valuenow={Math.round(percent)}
      aria-valuemin={0}
      aria-valuemax={100}
      onPointerDown={(event) => {
        event.preventDefault()
        event.currentTarget.setPointerCapture?.(event.pointerId)
        start.current = { at: place(event), size: measure(event.currentTarget) }
      }}
      onPointerMove={(event) => {
        if (start.current === null) return
        const { at, size } = start.current
        onSize(size + signed(place(event) - at), event.currentTarget)
      }}
      onPointerUp={stop}
      onPointerCancel={stop}
      onKeyDown={(event: KeyboardEvent<HTMLDivElement>) => {
        const delta = TOWARDS[event.key]
        const isAcross = axis === 'x' ? /Left|Right/ : /Up|Down/
        if (delta === undefined || !isAcross.test(event.key)) return
        event.preventDefault()
        onSize(measure(event.currentTarget) + signed(delta), event.currentTarget)
      }}
    />
  )
}
