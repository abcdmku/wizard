/** `<StepInspector>`: one step of a run or a mirror, on its own. */

import type { Manifest } from '@openwizard/core/inspect'
import { type CSSProperties, type ReactElement, useMemo } from 'react'
import type { Reading } from '../facts'
import { StateIcon } from '../graph/glyphs'
import { useNow } from '../hooks/use-now'
import { useSourceSnapshot } from '../hooks/use-source'
import {
  type DevtoolsSource,
  type DevtoolsTheme,
  type GraphSelection,
  isProjectedState,
  isRunSource,
} from '../types'
import { Root } from '../ui/Root'
import type { RenderValue } from '../values/context'
import { type Redact, redactReading } from '../values/redact'
import { countsDown } from '../words/step'
import { readStep, type StepView } from './read-step'
import { StepDetail } from './StepDetail'

/**
 * `<StepInspector>` props: the `source` (a run or a mirror), the `step` id and the run `path` of
 * its wizard (`[]` is the root). Pass `graph` to name other steps and explain more, and `onSelect`
 * to turn the steps around it into buttons.
 * @public
 */
export interface StepInspectorProps {
  readonly source: DevtoolsSource
  readonly step: string
  readonly path?: readonly string[]
  readonly graph?: Manifest
  readonly onSelect?: (selection: GraphSelection) => void
  readonly renderValue?: RenderValue
  readonly redact?: Redact
  readonly theme?: DevtoolsTheme
  readonly className?: string
  readonly style?: CSSProperties
}

const ROOT: readonly string[] = []

/**
 * Where a step stands and why: its status, attempts, deadline and error, what went in and out,
 * what it needs and where it leads.
 * @public
 */
export function StepInspector(props: StepInspectorProps): ReactElement {
  const { source, step, graph, redact, path = ROOT } = props
  const snapshot = useSourceSnapshot(source)
  const view = useMemo(() => {
    const run = isRunSource(source) ? source : undefined
    const reading = redactReading(readingOf(source, snapshot), redact)
    return readStep({ reading, graph, run }, { path, id: step })
  }, [source, snapshot, graph, path, step, redact])
  const now = useNow(countsDown(view.step), snapshot)
  return (
    <Root
      part="owd-inspector"
      theme={props.theme}
      className={props.className}
      style={props.style}
      redact={redact}
      renderValue={props.renderValue}
    >
      <div className="owd-tools">
        <StepTitle view={view} />
      </div>
      <div className="owd-scroll">
        <StepDetail
          view={view}
          at={{ path, id: step }}
          graph={graph}
          now={now}
          onSelect={props.onSelect}
        />
      </div>
    </Root>
  )
}

export function StepTitle({ view }: { readonly view: StepView }): ReactElement {
  const { state, title } = view
  return (
    <>
      <StateIcon state={state} />
      <h3 title={title}>{title}</h3>
    </>
  )
}

/** `getSnapshot()` of a source as something to read. A `select` projection may hold anything. */
export function readingOf(source: DevtoolsSource, snapshot: unknown): Reading {
  if (isRunSource(source)) return source.getSnapshot()
  return isProjectedState(snapshot) ? snapshot : undefined
}
