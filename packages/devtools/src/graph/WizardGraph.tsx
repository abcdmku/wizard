/** `<WizardGraph>`: a wizard as rows joined by lines, and where a run is on it. */

import type { CSSProperties, ReactElement } from 'react'
import { useControlled } from '../hooks/use-controlled'
import { useGraph } from '../hooks/use-graph'
import type { Density } from '../settings/view'
import type { DevtoolsTheme, GraphInput, GraphSelection, StepStatusMap } from '../types'
import { Root } from '../ui/Root'
import { findOnSlash } from './FindStep'
import { GraphView } from './GraphView'

/**
 * `<WizardGraph>` props: the wizard (`graph` from `inspect(wizard)`, or `wizard`) and where a run
 * is on it (`statuses`, `childPaths` and `activeStep` from `collectStatuses`). The map keeps
 * `selected`, `folds` and `find` itself unless you pass them.
 * @public
 */
export interface WizardGraphProps extends GraphInput {
  /** Key of the step the run is at (`stepKey(path, id)`). */
  readonly activeStep?: string | null
  /** Live statuses by step key (see `collectStatuses`). Without them the map shows the plan. */
  readonly statuses?: StepStatusMap
  /** Live child run paths from `collectStatuses()`. A mapped child gets one block per item. */
  readonly childPaths?: readonly (readonly string[])[]
  /** The time the bars of unfinished steps reach. Defaults to the clock. */
  readonly now?: number
  /** Selected step key, or `null` for none. */
  readonly selected?: string | null
  /** Receives the step, or `null` when the selected one is pressed again. */
  readonly onSelect?: (selection: GraphSelection | null) => void
  /** Show what each step is for, or one line per step. Defaults to `'comfortable'`. */
  readonly density?: Density
  /** Fade the steps that the selected one is not connected to (default `true`). */
  readonly focus?: boolean
  /** Draw every child wizard as one row (default `false`). */
  readonly fold?: boolean
  /** Child wizards that differ from `fold`, by step key. `true` is folded. */
  readonly folds?: Readonly<Record<string, boolean>>
  readonly onFoldsChange?: (folds: Readonly<Record<string, boolean>>) => void
  /** Keeps the steps with this text and fades the rest. */
  readonly find?: string
  readonly onFindChange?: (text: string) => void
  /** Show the find box (default `true`). */
  readonly showFind?: boolean
  /** Scroll to `activeStep` as it changes, until the reader scrolls (default `true`). */
  readonly follow?: boolean
  readonly theme?: DevtoolsTheme
  readonly className?: string
  readonly style?: CSSProperties
}

const NO_PATHS: readonly (readonly string[])[] = []
const NO_FOLDS: Readonly<Record<string, boolean>> = {}

/**
 * The map of a wizard, one row per step from top to bottom. A solid line always runs and a dashed
 * one runs only when something picks it. With `statuses`, each row says what its step is doing
 * and a bar shows when it was at work.
 * @public
 */
export function WizardGraph(props: WizardGraphProps): ReactElement {
  const definition = useGraph(props)
  const [selected, setSelected] = useControlled<string | null>(props.selected, null, undefined)
  const [folds, setFolds] = useControlled(props.folds, NO_FOLDS, props.onFoldsChange)
  const [find, setFind] = useControlled(props.find, '', props.onFindChange)
  return (
    <Root
      part="owd-graph"
      theme={props.theme}
      className={props.className}
      style={props.style}
      onKeyDown={findOnSlash}
    >
      {definition === undefined ? (
        <p className="owd-hint">
          Pass <code>wizard</code>, or <code>graph</code> from <code>inspect(wizard)</code>, to see
          the map.
        </p>
      ) : (
        <GraphView
          definition={definition}
          childPaths={props.childPaths ?? NO_PATHS}
          statuses={props.statuses}
          now={props.now}
          active={props.activeStep ?? null}
          selected={selected}
          density={props.density ?? 'comfortable'}
          focus={props.focus ?? true}
          fold={props.fold ?? false}
          folds={folds}
          find={find}
          showFind={props.showFind ?? true}
          follow={props.follow ?? true}
          onSelect={(selection) => {
            setSelected(selection?.key ?? null)
            props.onSelect?.(selection)
          }}
          onFolds={setFolds}
          onFind={setFind}
        />
      )}
    </Root>
  )
}
