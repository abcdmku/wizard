import type { Manifest } from '@openwizard/core/inspect'
import type { Stored } from '../../lib/use-stored'
import { FindStep } from '../map/find-step'
import { DENSITIES, useFlowView } from '../map/flow-view'
import { stopKey } from '../map/run-stops'
import { StatusChip } from '../map/status'
import type { RunPhase } from '../map/use-flow-run'
import { Choice, Toggle, ViewMenu } from '../ui/view-menu'
import { ExamplePicker } from './example-picker'
import type { Moment } from './recorder'
import type { RunnerSnapshot } from './runner'
import type { PlaygroundSample } from './samples'
import { SentenceText } from './sentence-text'
import { StageMap } from './stage-map'
import type { Playback } from './use-playback'
import { FONT_SIZES, type PlayView, SPEEDS } from './view'

interface StageProps {
  readonly sample: PlaygroundSample
  readonly graph: Manifest
  readonly snapshot: RunnerSnapshot
  readonly playback: Playback
  readonly phase: RunPhase
  readonly hasThrown: boolean
  readonly isEdited: boolean
  readonly selected: string | null
  readonly onSelect: (key: string | null) => void
  readonly onPoint: (key: string | null) => void
  readonly onRun: () => void
  readonly onChoose: (id: string) => void
  readonly onShowCode: () => void
  readonly settings: Stored<PlayView>
}

/** The stop the reader can do something about: one that waits, or the one that halted the run. */
function openStop(moment: Moment | undefined): string | undefined {
  if (!moment?.snapshot) return undefined
  const wait = moment.waits[0]
  if (wait) return stopKey(wait.path, wait.step)
  return [...moment.stops].find(([, stop]) => stop.kind === 'failed')?.[0]
}

/** Where the run last began to wait or stopped, before anyone answered it. */
const lastOpening = (moments: readonly Moment[]) =>
  moments
    .map(({ snapshot, sentence }) => snapshot !== null && sentence.tone !== undefined)
    .lastIndexOf(true)

function Now({ snapshot, playback, hasThrown, isEdited }: StageProps) {
  const { status, problems } = snapshot
  const cannotRun = problems.some(({ kind }) => kind === 'syntax')
  if (hasThrown)
    return <p>{cannotRun ? 'This code has a syntax error.' : 'The code threw an error.'}</p>
  if (playback.moment) return <SentenceText sentence={playback.moment.sentence} />
  if (isEdited) return <p>This is your new flow. Run it to see what happens.</p>
  if (status === 'done') return <p>Nothing ran. The definition alone is enough to draw this.</p>
  return <p>Loading the editor</p>
}

/** The title, the map and the controls that move through the run. */
export function Stage(props: StageProps) {
  const { sample, graph, snapshot, playback, selected, isEdited } = props
  const { moments } = snapshot
  const { moment, position, isAtEnd, isPlaying } = playback
  const answerable = moment?.snapshot ? position : isAtEnd ? lastOpening(moments) : -1
  const stop = openStop(moments[answerable])
  const mustRunAgain = isEdited || (isAtEnd && snapshot.isAnswered)
  const isMoving = isPlaying && !isAtEnd
  const { value: view, change } = props.settings
  const flow = useFlowView(graph, view, selected)

  const press = () => {
    if (mustRunAgain) props.onRun()
    else if (isAtEnd) playback.play(0)
    else if (isMoving) playback.show(position)
    else playback.play()
  }
  const label = isEdited
    ? 'Run your changes'
    : mustRunAgain
      ? 'Start over'
      : isAtEnd
        ? 'Replay'
        : isMoving
          ? 'Pause'
          : 'Play'

  return (
    <section className="play-stage" aria-label="The run">
      <header className="play-stage-head">
        <div>
          <h1>{sample.title}</h1>
          <p>{sample.about}</p>
        </div>
        <ExamplePicker current={sample.id} onChoose={props.onChoose} />
      </header>
      <div className="play-stage-now" aria-live={isMoving ? 'off' : 'polite'}>
        <StatusChip phase={props.phase} />
        <Now {...props} />
      </div>
      <div className="flow-tools">
        <FindStep
          query={flow.query}
          matches={flow.matches}
          total={graph.nodes.length}
          selected={selected}
          onQuery={flow.setQuery}
          onSelect={props.onSelect}
        />
        <ViewMenu onReset={props.settings.reset} isDefault={props.settings.isDefault}>
          <Choice
            label="Playback"
            options={SPEEDS}
            value={view.speed}
            onChange={(speed) => change({ speed })}
          />
          <Toggle
            label="Run on open"
            isOn={view.autoRun}
            onChange={(autoRun) => change({ autoRun })}
          />
          <Choice
            label="Density"
            options={DENSITIES}
            value={view.density}
            onChange={(density) => change({ density })}
          />
          <Toggle
            label="Focus the path"
            hint="Fade steps the selected one is not connected to"
            isOn={view.focus}
            onChange={(focus) => change({ focus })}
          />
          <Toggle
            label="Fold child wizards"
            isOn={view.fold}
            onChange={(fold) => change({ fold })}
          />
          <Choice
            label="Code size"
            options={FONT_SIZES}
            value={view.fontSize}
            onChange={(fontSize) => change({ fontSize })}
          />
          <Toggle label="Wrap long lines" isOn={view.wrap} onChange={(wrap) => change({ wrap })} />
        </ViewMenu>
      </div>
      <StageMap
        graph={graph}
        live={moment?.stops}
        view={flow}
        isCompact={view.density === 'compact'}
        active={moment?.stop ?? null}
        selected={selected}
        onSelect={props.onSelect}
        onPoint={props.onPoint}
      />
      <div className="play-stage-controls">
        <button
          type="button"
          className="button"
          onClick={press}
          disabled={moments.length === 0 && !isEdited}
        >
          {label}
        </button>
        <input
          type="range"
          aria-label="Moment of the run"
          aria-valuetext={
            moment ? `${moment.sentence.subject ?? ''} ${moment.sentence.text}`.trim() : undefined
          }
          min={0}
          max={Math.max(1, moments.length - 1)}
          value={position}
          disabled={moments.length < 2}
          style={{
            ['--done' as string]: `${(100 * position) / Math.max(1, moments.length - 1)}%`,
          }}
          onChange={(event) => playback.show(Number(event.target.value))}
        />
        <button
          type="button"
          className="button button-line play-stage-answer"
          disabled={!stop || stop === selected}
          onClick={() => {
            if (!stop) return
            playback.show(answerable)
            props.onSelect(stop)
          }}
        >
          {moments[answerable]?.phase === 'halted' ? 'Fix it yourself' : 'Answer it yourself'}
        </button>
        <button
          type="button"
          className="button button-line play-stage-code"
          onClick={props.onShowCode}
        >
          Show the code
        </button>
      </div>
    </section>
  )
}
