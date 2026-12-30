import { inspect } from '@openwizard/core/inspect'
import { useNavigate, useSearch } from '@tanstack/react-router'
import { useEffect, useMemo, useState } from 'react'
import { useStored } from '../../lib/use-stored'
import { findStepSources } from '../map/step-source'
import type { RunPhase } from '../map/use-flow-run'
import { SiteHeader } from '../site-header'
import { Splitter } from '../ui/splitter'
import { type Suggestion, suggest } from './answers'
import type { Destination, Mark } from './code-editor'
import { CodePanel } from './code-panel'
import { type PlaygroundSample, samples } from './samples'
import { Stage } from './stage'
import { StopPanel } from './stop-panel'
import { Story } from './story'
import { usePlayback } from './use-playback'
import { usePlayground } from './use-playground'
import { PLAY_VIEW } from './view'

/** `/playground?example=07-dag-pipeline`. An address without an example opens the first one. */
function requestedSample(search: unknown): PlaygroundSample {
  const id = typeof search === 'object' && search && 'example' in search ? search.example : null
  return samples.find((sample) => sample.id === id) ?? samples[0]
}

export function PlaygroundPage() {
  const search = useSearch({ strict: false })
  const navigate = useNavigate()
  // The static page has no query string, so the requested example loads after hydration.
  const settings = useStored('playground', PLAY_VIEW)
  const view = settings.value
  const playground = usePlayground(samples[0], view.autoRun)
  const { sample, files, snapshot, loadSample } = playground
  const { moments, status, problems } = snapshot
  const playback = usePlayback(moments, snapshot.recording, view.speed)
  const { moment, position } = playback

  const [selected, setSelected] = useState<string | null>(null)
  const [pointed, setPointed] = useState<string | null>(null)
  const [activeFile, setActiveFile] = useState(sample.files[0].name)
  const [destination, setDestination] = useState<Destination | null>(null)
  const [pane, setPane] = useState<'run' | 'code'>('run')

  const wanted = requestedSample(search)
  useEffect(() => {
    loadSample(wanted)
    setActiveFile(wanted.files[0].name)
    setSelected(null)
    setDestination(null)
  }, [wanted, loadSample])

  const drawn = useMemo(() => inspect(sample.wizard), [sample])
  const graph = (moment && snapshot.graphs[moment.run]) ?? snapshot.graph ?? drawn
  const sources = useMemo(() => findStepSources(files, graph), [files, graph])
  const hasThrown = status === 'error' && playback.isAtEnd
  const phase: RunPhase = hasThrown ? 'failed' : (moment?.phase ?? 'idle')

  const markedStop = pointed ?? selected ?? moment?.stop ?? null
  const source = sources.find(({ key }) => key === markedStop)
  const mark: Mark | null = source
    ? { ...source, kind: moment?.stops.get(source.key)?.kind ?? 'idle' }
    : null

  const goTo = (next: Destination) => {
    setActiveFile(next.file)
    setDestination(next)
    setPane('code')
  }
  const select = (key: string | null) => {
    setSelected(key)
    const file = sources.find((source) => source.key === key)?.file
    if (file) setActiveFile(file)
  }
  const selectAt = (file: string, line: number) => {
    const inside = sources.filter(
      (source) => source.file === file && source.firstLine <= line && line <= source.lastLine,
    )
    setSelected(inside.at(-1)?.key ?? null)
  }
  const run = () => {
    playground.run()
    setSelected(null)
    setPane('run')
  }
  const answer = ({ answer }: Suggestion) => {
    playground.answer(position, answer)
    playback.play(position)
    setSelected(null)
  }

  return (
    <div
      className="play"
      data-view={pane}
      data-hold=""
      style={{ ['--stage' as string]: `${view.stage}%`, ['--side' as string]: `${view.side}%` }}
    >
      <SiteHeader />
      <Stage
        sample={sample}
        graph={graph}
        snapshot={snapshot}
        playback={playback}
        phase={phase}
        hasThrown={hasThrown}
        isEdited={playground.isEdited}
        selected={selected}
        onSelect={select}
        onPoint={setPointed}
        onRun={run}
        onChoose={(id) => void navigate({ to: '/playground', search: { example: id } })}
        onShowCode={() => setPane('code')}
        settings={settings}
      />
      <CodePanel
        files={files}
        activeFile={activeFile}
        onOpenFile={setActiveFile}
        mark={mark}
        destination={destination}
        problems={problems}
        isEdited={playground.isEdited}
        onGoTo={goTo}
        onCursor={selectAt}
        onChange={playground.updateFile}
        onReady={playground.setApi}
        onRun={run}
        onShowRun={() => setPane('run')}
        fontSize={view.fontSize}
        wrap={view.wrap}
      />
      {selected ? (
        <StopPanel
          key={selected}
          stop={selected}
          graph={graph}
          moment={moment}
          suggestions={moment ? suggest(moment, selected, graph, snapshot.answers) : []}
          onAnswer={answer}
          onClose={() => setSelected(null)}
        />
      ) : (
        <Story
          snapshot={snapshot}
          position={position}
          onShow={playback.show}
          hasPrints={view.prints}
          onTogglePrints={() => settings.change({ prints: !view.prints })}
        />
      )}
      <Splitter
        label="Width of the run"
        between="columns"
        value={view.stage}
        min={25}
        max={70}
        onChange={(stage) => settings.change({ stage })}
      />
      <Splitter
        label="Height of the events"
        between="rows"
        value={view.side}
        min={15}
        max={70}
        onChange={(side) => settings.change({ side })}
      />
    </div>
  )
}
