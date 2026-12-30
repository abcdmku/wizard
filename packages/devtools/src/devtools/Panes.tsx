/** The map, the step and the events, side by side or stacked, with an edge between each two. */

import { Fragment, type ReactElement, type ReactNode } from 'react'
import type { DevtoolsPane, DevtoolsView } from '../settings/view'
import { Splitter } from '../ui/Splitter'

const NAMES = { map: 'Map', step: 'Step', events: 'Events' } as const
const MIN_PIXELS = 120

export function Panes({
  view,
  change,
  isStacked,
  parts,
}: {
  readonly view: DevtoolsView
  readonly change: (change: Partial<DevtoolsView>) => void
  readonly isStacked: boolean
  readonly parts: Readonly<Record<DevtoolsPane, ReactNode>>
}): ReactElement {
  const { panes, paneSizes } = view
  const side = isStacked ? 'height' : 'width'
  const pixels = (element: Element | null | undefined) =>
    element?.getBoundingClientRect()[side] ?? 0

  /** Moves room between two neighbours and leaves the others alone. */
  const resize = (first: DevtoolsPane, second: DevtoolsPane) => (size: number, edge: Element) => {
    const room = pixels(edge.previousElementSibling) + pixels(edge.nextElementSibling)
    if (room <= 2 * MIN_PIXELS) return
    const share = Math.max(MIN_PIXELS, Math.min(room - MIN_PIXELS, size)) / room
    const both = paneSizes[first] + paneSizes[second]
    const round = (value: number) => Math.round(value * 1_000) / 1_000
    change({
      paneSizes: {
        ...paneSizes,
        [first]: round(both * share),
        [second]: round(both * (1 - share)),
      },
    })
  }
  return (
    <div className="owd-body" data-stacked={isStacked ? '' : undefined}>
      {panes.map((pane, index) => {
        const next = panes[index + 1]
        return (
          <Fragment key={pane}>
            <section
              className={`owd-pane owd-pane-${pane}`}
              aria-label={NAMES[pane]}
              style={{ flexGrow: paneSizes[pane] }}
            >
              {parts[pane]}
            </section>
            {next !== undefined && (
              <Splitter
                label={`Resize ${NAMES[pane]} and ${NAMES[next]}`}
                axis={isStacked ? 'y' : 'x'}
                percent={(100 * paneSizes[pane]) / (paneSizes[pane] + paneSizes[next])}
                measure={(edge) => pixels(edge.previousElementSibling)}
                onSize={resize(pane, next)}
              />
            )}
          </Fragment>
        )
      })}
    </div>
  )
}
