import type { FlowMapStop } from '@openwizard/core/inspect'
import type { ReactElement } from 'react'
import type { StepStatusInfo } from '../types'
import { Icon } from '../ui/Icon'
import { phraseOf } from '../words/list'
import { isAlive, type StopState, stopText, waits } from '../words/step'
import type { TimeScale } from './time-scale'
import { keyOf } from './visible'

export interface RowProps {
  readonly stop: FlowMapStop
  readonly info: StepStatusInfo | undefined
  /** Absent for a map without a run. */
  readonly state: StopState | undefined
  /** The state a folded child wizard shows for the steps inside it. */
  readonly inside: StopState | undefined
  readonly isDescribed: boolean
  /** False for the row of a mapped item, which has no record of its own. */
  readonly canSelect: boolean
  readonly isSelected: boolean
  /** The step pane shows this step without the reader having chosen it. */
  readonly isShown: boolean
  readonly isActive: boolean
  readonly isFaded: boolean
  readonly isTabStop: boolean
  readonly scale: TimeScale | undefined
  readonly now: number | undefined
}

const INSIDE: Readonly<Partial<Record<StopState, string>>> = {
  failed: 'Failed inside',
  retrying: 'Trying again inside',
  waiting: 'Waiting inside',
  running: 'Running inside',
}

function noteOf({ stop, info, state, inside }: RowProps): string {
  if (inside !== undefined) return INSIDE[inside] ?? ''
  if (info !== undefined) return stopText(info, stop.step)
  return state === undefined ? phraseOf(stop.notes) : ''
}

/** One step: its name, when it was at work and where it stands. */
export function Row(props: RowProps): ReactElement {
  const { stop, scale } = props
  const { step, title, hidden } = stop
  const note = noteOf(props)
  const canFold = step.child !== undefined
  return (
    <div
      role="treeitem"
      className="owd-row"
      tabIndex={props.isTabStop ? 0 : -1}
      aria-level={step.path.length + 1}
      aria-selected={props.isSelected}
      aria-expanded={canFold ? hidden === undefined : undefined}
      aria-current={props.isActive ? 'step' : undefined}
      aria-disabled={props.canSelect ? undefined : true}
      data-step={keyOf(step)}
      data-state={props.inside ?? props.state}
      data-shown={props.isShown ? '' : undefined}
      data-faded={props.isFaded ? '' : undefined}
    >
      <span className="owd-line">
        <span className="owd-name" title={title}>
          <strong>{title}</strong>
          {canFold && (
            <span
              className="owd-fold"
              data-fold=""
              title={hidden === undefined ? 'Fold (Left)' : 'Unfold (Right)'}
            >
              <Icon name="fold" />
            </span>
          )}
        </span>{' '}
        {scale && (
          <span className="owd-track">
            <Bar {...props} scale={scale} />
          </span>
        )}
        <span className="owd-note" title={note}>
          {note}
        </span>
      </span>{' '}
      {props.isDescribed && (
        <span className="owd-about" title={step.description}>
          {step.description}
        </span>
      )}
    </div>
  )
}

const percent = (share: number) => `${Math.round(share * 10_000) / 100}%`

/** When the step was at work. One that still waits stays open to the right. */
function Bar({
  stop,
  info,
  state,
  inside,
  scale,
  now,
}: RowProps & { readonly scale: TimeScale }): ReactElement | null {
  if (info?.enteredAt === undefined || state === undefined || state === 'skipped') return null
  const from = scale(info.enteredAt)
  const isOpen = isAlive(state)
  const to = isOpen && state === 'waiting' ? 1 : scale(info.endedAt ?? now ?? info.enteredAt)
  return (
    <span
      className="owd-bar"
      data-state={inside ?? state}
      data-waits={waits(stop.step) ? '' : undefined}
      style={{ left: percent(from), width: percent(Math.max(0, to - from)) }}
    />
  )
}
