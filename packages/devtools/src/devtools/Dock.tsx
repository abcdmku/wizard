/** The frame of the open panel: where it sits and how large it is. */

import { type CSSProperties, type ReactElement, type ReactNode, useEffect, useRef } from 'react'
import { findOnSlash } from '../graph/FindStep'
import type { DevtoolsView } from '../settings/view'
import { Root } from '../ui/Root'
import { Splitter } from '../ui/Splitter'
import type { ValueRules } from '../values/context'

const MIN = { height: 200, width: 320 } as const
/** Some of the page stays visible, so the edge can be reached again. */
const MAX_SHARE = 0.92

/** How high the View menu can be before it would leave the panel. */
const roomOf = ({ position, height }: DevtoolsView) =>
  position === 'bottom' ? `${height}px` : undefined

export function Dock({
  view,
  change,
  windowSize,
  takesFocus,
  redact,
  renderValue,
  children,
}: ValueRules & {
  readonly view: DevtoolsView
  readonly change: (change: Partial<DevtoolsView>) => void
  readonly windowSize: { readonly width: number; readonly height: number }
  /** The reader just opened the panel, so the keyboard continues here. */
  readonly takesFocus: boolean
  readonly children: ReactNode
}): ReactElement {
  const { position, full } = view
  const side = position === 'bottom' ? 'height' : 'width'
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    if (takesFocus) panel.current?.focus()
  }, [takesFocus])
  const resize = (pixels: number) => {
    const max = windowSize[side] * MAX_SHARE
    change({ [side]: Math.round(Math.max(MIN[side], Math.min(max, pixels))) })
  }
  return (
    <Root part="owd-devtools" theme={view.theme} redact={redact} renderValue={renderValue}>
      <section
        ref={panel}
        className="owd-panel"
        aria-label="Devtools"
        tabIndex={-1}
        data-position={position}
        data-full={full ? '' : undefined}
        style={
          full ? undefined : ({ [side]: view[side], '--owd-room': roomOf(view) } as CSSProperties)
        }
        onKeyDown={findOnSlash}
      >
        {!full && (
          <Splitter
            label="Resize the panel"
            axis={position === 'bottom' ? 'y' : 'x'}
            percent={(100 * view[side]) / windowSize[side]}
            isReversed={position !== 'left'}
            measure={() => panel.current?.getBoundingClientRect()[side] || view[side]}
            onSize={resize}
          />
        )}
        {children}
      </section>
    </Root>
  )
}
