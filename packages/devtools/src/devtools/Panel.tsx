/** The contents of the open panel. A run brings a history, and a mirror only its state. */

import type { Manifest } from '@openwizard/core/inspect'
import { type ReactElement, useMemo } from 'react'
import { EventList } from '../events/EventList'
import type { EventBuffer } from '../events/event-buffer'
import { factsAt, type StepRef } from '../facts'
import { GraphView } from '../graph/GraphView'
import { instanceGraph } from '../graph/instances'
import { keyOf } from '../graph/visible'
import { useGraph } from '../hooks/use-graph'
import { useWindowSize } from '../hooks/use-window-size'
import { readStep } from '../inspector/read-step'
import { StepDetail } from '../inspector/StepDetail'
import { StepTitle } from '../inspector/StepInspector'
import type { Settings } from '../settings/use-settings'
import type { Moment } from '../timeline/moments'
import type { ReplayWindowStore } from '../timeline/replay-window'
import { MissingStart, TimelineBar } from '../timeline/TimelineBar'
import { type History, useHistory } from '../timeline/use-history'
import { type GraphSelection, type MirrorSource, type RunSource, stepKey } from '../types'
import { IconButton } from '../ui/IconButton'
import type { DevtoolsProps } from './Devtools'
import { Dock } from './Dock'
import { Header } from './Header'
import { Panes } from './Panes'
import { type Scene, useScene } from './use-scene'
import { ViewMenu } from './ViewMenu'

/** Below this the panes are stacked. */
const SIDE_BY_SIDE = 760

export interface PanelProps extends DevtoolsProps {
  readonly settings: Settings
  readonly takesFocus: boolean
  readonly onClose: () => void
}

export function RunPanel({
  run,
  buffer,
  store,
  ...props
}: PanelProps & {
  readonly run: RunSource
  readonly buffer: EventBuffer
  readonly store: ReplayWindowStore
}): ReactElement {
  const graph = useGraph(props)
  const history = useHistory(run, buffer, store)
  const { past } = history
  const scene = useScene(run, graph, props.redact, past)
  return (
    <Panel
      {...props}
      id={run.id}
      graph={graph}
      scene={scene}
      history={history}
      run={past === null ? run : undefined}
    />
  )
}

export function MirrorPanel({
  mirror,
  ...props
}: PanelProps & { readonly mirror: MirrorSource }): ReactElement {
  const graph = useGraph(props)
  const scene = useScene(mirror, graph, props.redact)
  return <Panel {...props} id={mirror.instanceId ?? ''} graph={graph} scene={scene} />
}

/** The step an event is about, so the step pane follows the story while the timeline moves. */
function stepOf(moment: Moment | undefined): StepRef | undefined {
  const event = moment?.event
  if (event === undefined || !('step' in event) || typeof event.step !== 'string') return undefined
  return { path: event.path, id: event.step }
}

function Panel({
  id,
  graph,
  scene,
  history,
  run,
  settings,
  takesFocus,
  onClose,
  ...props
}: Omit<PanelProps, 'graph'> & {
  readonly id: string
  readonly graph: Manifest | undefined
  readonly scene: Scene
  readonly history?: History
  /** The live run, left out while the panel shows the past. */
  readonly run?: RunSource | undefined
}): ReactElement {
  const { view, change } = settings
  const { reading, childPaths, headline } = scene
  const windowSize = useWindowSize()
  const isPast = history !== undefined && history.past !== null
  const moment = isPast ? history.moments[history.index] : undefined
  const steps = useMemo(
    () => (graph === undefined ? [] : instanceGraph(graph, childPaths).nodes),
    [graph, childPaths],
  )
  const picked = steps.find((step) => keyOf(step) === view.selected)
  const auto = stepOf(moment) ?? headline.focus
  const at = picked ?? auto
  const key = at === undefined ? null : stepKey(at.path, at.id)
  const autoKey = auto === undefined ? null : stepKey(auto.path, auto.id)
  const step = useMemo(
    () => (at === undefined ? undefined : readStep({ reading, graph, run }, at)),
    [reading, graph, run, at],
  )
  const status = factsAt(reading, [])?.status
  const select = (selection: GraphSelection | null) => change({ selected: selection?.key ?? null })
  const isFull = view.full || view.position === 'bottom'
  const width = isFull ? windowSize.width : Math.min(view.width, windowSize.width)
  const { filter } = view
  const isFiltering = filter.step !== undefined && filter.step === key

  const parts = {
    map:
      graph === undefined ? (
        <p className="owd-hint">
          Pass <code>wizard</code> or <code>graph</code> to see the map.
        </p>
      ) : (
        <GraphView
          definition={graph}
          childPaths={childPaths}
          statuses={scene.statuses}
          latest={scene.latest}
          now={moment?.event?.at ?? scene.now}
          isPast={isPast}
          active={autoKey}
          selected={picked === undefined ? null : view.selected}
          shown={key}
          density={view.density}
          focus={view.focus}
          fold={view.fold}
          folds={view.folds}
          find={view.find}
          showFind
          follow={view.follow}
          onSelect={select}
          onFolds={(folds) => change({ folds })}
          onFind={(find) => change({ find })}
        />
      ),
    step: (
      <>
        <div className="owd-tools">
          {step && <StepTitle view={step} />}
          {history && (
            <IconButton
              icon="filter"
              label="Show only the events of this step"
              isOn={isFiltering}
              isDisabled={key === null}
              onPress={() => {
                const { step: _, ...rest } = filter
                change({ filter: isFiltering || key === null ? rest : { ...rest, step: key } })
              }}
            />
          )}
          <IconButton
            icon="follow"
            label={picked === undefined ? 'This step holds the run' : 'Show the current step'}
            isOn={picked === undefined}
            isDisabled={picked === undefined}
            onPress={() => select(null)}
          />
        </div>
        <div className="owd-scroll">
          {step && at && (
            <StepDetail view={step} at={at} graph={graph} now={scene.now} onSelect={select} />
          )}
        </div>
      </>
    ),
    events:
      history === undefined ? (
        <p className="owd-hint">
          A mirror has no events and no timeline. Open the panel over the run itself to see them.
        </p>
      ) : (
        <EventList
          events={history.events}
          origin={history.origin}
          selected={moment?.event}
          dimsAhead
          filter={filter}
          showFilter
          onFilter={(filter) => change({ filter })}
          onSelect={history.goTo}
        >
          <MissingStart history={history} />
        </EventList>
      ),
  }
  return (
    <Dock
      view={view}
      change={change}
      windowSize={windowSize}
      takesFocus={takesFocus}
      redact={props.redact}
      renderValue={props.renderValue}
    >
      <Header
        name={props.title ?? graph?.name ?? 'OpenWizard'}
        id={id}
        status={status}
        headline={headline}
      >
        {props.actions?.({
          status,
          isPast,
          step: at === undefined || key === null ? null : { id: at.id, path: at.path, key },
        })}
        <ViewMenu settings={settings} />
        <IconButton
          icon={view.full ? 'shrink' : 'grow'}
          label={view.full ? 'Dock the panel' : 'Fill the window'}
          onPress={() => change({ full: !view.full })}
        />
        <IconButton icon="close" label="Close the devtools" onPress={onClose} />
      </Header>
      {history && <TimelineBar history={history} />}
      <Panes view={view} change={change} isStacked={width < SIDE_BY_SIDE} parts={parts} />
    </Dock>
  )
}
