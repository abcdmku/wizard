import type { KeyboardEvent, PointerEvent } from 'react'

interface SplitterProps {
  readonly label: string
  /** The edge between columns, or the one between rows. */
  readonly between: 'columns' | 'rows'
  /** Share of the container, in percent, that the pane before (columns) or below (rows) gets. */
  readonly value: number
  readonly min: number
  readonly max: number
  readonly onChange: (value: number) => void
}

/** A line between two panes. Drag it, or focus it and use the arrow keys. */
export function Splitter({ label, between, value, min, max, onChange }: SplitterProps) {
  const set = (next: number) => onChange(Math.round(Math.min(max, Math.max(min, next)) * 10) / 10)
  const drag = (event: PointerEvent<HTMLDivElement>) => {
    if (!event.currentTarget.hasPointerCapture(event.pointerId)) return
    const box = event.currentTarget.parentElement?.getBoundingClientRect()
    if (!box) return
    set(
      between === 'columns'
        ? (100 * (event.clientX - box.left)) / box.width
        : (100 * (box.bottom - event.clientY)) / box.height,
    )
  }
  const press = (event: KeyboardEvent) => {
    const step = { ArrowRight: 2, ArrowUp: 2, ArrowLeft: -2, ArrowDown: -2 }[event.key]
    if (!step) return
    event.preventDefault()
    set(value + step)
  }
  return (
    // biome-ignore lint/a11y/useSemanticElements: an hr cannot be dragged or hold a value
    <div
      className="splitter"
      data-between={between}
      role="separator"
      tabIndex={0}
      aria-label={label}
      aria-orientation={between === 'columns' ? 'vertical' : 'horizontal'}
      aria-valuenow={value}
      aria-valuemin={min}
      aria-valuemax={max}
      onPointerDown={(event) => event.currentTarget.setPointerCapture(event.pointerId)}
      onPointerMove={drag}
      onKeyDown={press}
    />
  )
}
