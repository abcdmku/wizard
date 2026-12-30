/** Everything a reader can change about the panel, what it starts as and what is remembered. */

import type { EventFilter } from '../events/filter'
import type { DevtoolsTheme } from '../types'

/** Where the `<Devtools>` panel docks. @public */
export type DockPosition = 'bottom' | 'left' | 'right'

/** A part of the panel below the timeline. @public */
export type DevtoolsPane = 'map' | 'step' | 'events'

/** `comfortable` shows what each step is for. `compact` is one line per step. @public */
export type Density = 'comfortable' | 'compact'

/**
 * The settings of `<Devtools>`. Fix one with `view`, or give it a first value with `defaultView`.
 * All but `selected`, `find` and `filter` are remembered.
 * @public
 */
export interface DevtoolsView {
  readonly open: boolean
  readonly position: DockPosition
  /** Pixels, while docked to the bottom. */
  readonly height: number
  /** Pixels, while docked to a side. */
  readonly width: number
  /** Fill the window. */
  readonly full: boolean
  /** The panes to show, in order. */
  readonly panes: readonly DevtoolsPane[]
  /** Room of each pane, relative to the others. */
  readonly paneSizes: Readonly<Record<DevtoolsPane, number>>
  readonly theme: DevtoolsTheme
  readonly density: Density
  /** Fade the steps that the selected one is not connected to. */
  readonly focus: boolean
  /** Draw child wizards as one row. */
  readonly fold: boolean
  /** Child wizards that differ from `fold`, by step key. `true` is folded. */
  readonly folds: Readonly<Record<string, boolean>>
  /** Keep the active step in view while the run moves. */
  readonly follow: boolean
  /** Step key. `null` shows the step that holds the run. */
  readonly selected: string | null
  /** Text to find a step by. */
  readonly find: string
  readonly filter: EventFilter
}

export const PANES: readonly DevtoolsPane[] = ['map', 'step', 'events']

export const DEFAULT_VIEW: DevtoolsView = {
  open: false,
  position: 'bottom',
  height: 420,
  width: 480,
  full: false,
  panes: PANES,
  paneSizes: { map: 6, step: 4, events: 4 },
  theme: 'system',
  density: 'compact',
  focus: true,
  fold: false,
  folds: {},
  follow: true,
  selected: null,
  find: '',
  filter: {},
}

type Remembered = Exclude<keyof DevtoolsView, 'selected' | 'find' | 'filter'>

const isBoolean = (value: unknown) => typeof value === 'boolean'
const isSize = (value: unknown) => typeof value === 'number' && value > 0
const isOneOf =
  (...options: readonly string[]) =>
  (value: unknown) =>
    options.some((option) => option === value)
const isRecord = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** Storage may hold anything: another version of the panel wrote it, or a person did. */
const CHECKS: Readonly<Record<Remembered, (value: unknown) => boolean>> = {
  open: isBoolean,
  full: isBoolean,
  focus: isBoolean,
  fold: isBoolean,
  follow: isBoolean,
  height: isSize,
  width: isSize,
  position: isOneOf('bottom', 'left', 'right'),
  theme: isOneOf('light', 'dark', 'system'),
  density: isOneOf('comfortable', 'compact'),
  panes: (value) =>
    Array.isArray(value) && new Set(value).size === value.length && value.every(isOneOf(...PANES)),
  paneSizes: (value) => isRecord(value) && PANES.every((pane) => isSize(value[pane])),
  folds: (value) => isRecord(value) && Object.values(value).every(isBoolean),
}

/** The settings worth keeping, with everything unknown or broken left out. */
export function rememberable(value: unknown): Partial<DevtoolsView> {
  if (!isRecord(value)) return {}
  return Object.fromEntries(
    Object.entries(CHECKS)
      .filter(([key, isValid]) => isValid(value[key]))
      .map(([key]) => [key, value[key]]),
  )
}
