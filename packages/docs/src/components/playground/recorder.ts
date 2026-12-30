/** Keep every moment of a run, so the reader can play it back, step through it and answer it. */
import type { AnyWizardDefinition, Explanation, Run, RunEvent, Snapshot } from '@openwizard/core'
import { inspect, type Manifest, toFlowMap } from '@openwizard/core/inspect'
import { readStops, type StopStates, stopKey } from '../map/run-stops'
import type { RunPhase } from '../map/use-flow-run'
import { runAt } from './child-path'
import { type Sentence, stepOf, tell } from './tell'

export type LiveRun = Run<AnyWizardDefinition>
export type Wait = ReturnType<LiveRun['waitingFor']>[number]

/** What the reader gets to know about a stop they select. */
export interface StopDetail {
  readonly explanation: Explanation<AnyWizardDefinition>
  readonly output?: unknown
}

export interface Moment {
  readonly id: number
  /** Index into `runs`. */
  readonly run: number
  readonly at: number
  /** Milliseconds since the moment before, on the clock of the run. */
  readonly gap: number
  readonly phase: RunPhase
  readonly stops: StopStates
  /** The stop this moment is about. */
  readonly stop: string | null
  readonly sentence: Sentence
  readonly details: ReadonlyMap<string, StopDetail>
  readonly waits: readonly Wait[]
  /** Present while the run waits or has stopped, so the reader can take it from here. */
  readonly snapshot: Snapshot<AnyWizardDefinition> | null
}

/** Something the code printed after `after` moments. */
export interface Print {
  readonly id: number
  readonly after: number
  readonly isError: boolean
  readonly text: string
}

interface RecordedRun {
  readonly run: LiveRun
  readonly graph: Manifest
  readonly titles: ReadonlyMap<string, string>
  /** The options the code passed to `create` or `resume`. */
  readonly options: Readonly<Record<string, unknown>>
  /** Ends the run without recording that its process is gone. */
  readonly close: () => void
  isDisposed: boolean
}

/** Enough for every example, and a stop for a loop that never ends. */
const LIMIT = 500

function detailsOf(root: LiveRun, stops: StopStates, graph: Manifest) {
  const details = new Map<string, StopDetail>()
  for (const node of graph.nodes) {
    const key = stopKey(node.path, node.id)
    if (!stops.has(key)) continue
    try {
      const run = runAt(root, node.path)
      const record = run.getState().steps[node.id]
      details.set(key, {
        explanation: run.explain(node.id),
        ...(record?.output === undefined ? {} : { output: record.output }),
      })
    } catch {
      // The steps inside a mapped child belong to its items, so there is no single answer.
    }
  }
  return details
}

function phaseOf(run: LiveRun, event: RunEvent, waits: readonly Wait[]): RunPhase {
  if (event.type === 'step.failed') return 'failed'
  const { status } = run.getState()
  if (status === 'cancelled') return 'failed'
  if (status === 'compensating' || (status === 'waiting' && waits.length === 0)) return 'running'
  return status
}

/** Work in progress is lost with its process. Everything else is in the snapshot. */
const cutOff = (stops: StopStates): StopStates =>
  new Map(
    [...stops].map(([key, stop]) => [
      key,
      stop.kind === 'running' ? { kind: 'failed', text: 'Cut off' } : stop,
    ]),
  )

export function createRecorder(onChange: () => void) {
  let moments: Moment[] = []
  let prints: Print[] = []
  let nextId = 0
  const runs: RecordedRun[] = []
  /** The last payload of each event and the last output of each form, to suggest as an answer. */
  const answers = new Map<string, unknown>()

  const push = (moment: Omit<Moment, 'id' | 'gap'>) => {
    if (moments.length >= LIMIT) return
    const last = moments.at(-1)
    moments.push({ ...moment, id: nextId++, gap: last ? Math.max(0, moment.at - last.at) : 0 })
    onChange()
  }

  const record = (index: number, event: RunEvent) => {
    const recorded = runs[index]
    if (!recorded || recorded.isDisposed) return
    const { run, graph, titles } = recorded
    if (event.type === 'event.received') answers.set(event.event, event.payload)
    const id = stepOf(event)
    const stop = id === undefined ? null : stopKey(event.path, id)
    const stops = readStops(run)
    const state = stop === null ? undefined : stops.get(stop)
    const titleOf = (step: string) => titles.get(stopKey(event.path, step)) ?? step
    const sentence = tell({
      event,
      subject: id === undefined ? '' : titleOf(id),
      titleOf,
      waiting: state?.kind === 'waiting' ? state.text : undefined,
    })
    if (!sentence) return
    const waits = run.waitingFor()
    const phase = phaseOf(run, event, waits)
    push({
      run: index,
      at: event.at,
      phase,
      stops,
      stop,
      sentence,
      details: detailsOf(run, stops, graph),
      waits,
      snapshot: phase === 'waiting' || phase === 'halted' ? run.getSnapshot() : null,
    })
    for (const node of graph.nodes) {
      const output =
        node.kind === 'view' && moments.at(-1)?.details.get(stopKey(node.path, node.id))?.output
      if (output) answers.set(stopKey(node.path, node.id), output)
    }
  }

  const dispose = (index: number) => {
    const recorded = runs[index]
    if (!recorded || recorded.isDisposed) return
    const last = moments.filter((moment) => moment.run === index).at(-1)
    recorded.close()
    if (last?.phase === 'running' || last?.phase === 'waiting')
      push({
        ...last,
        phase: 'dead',
        stop: null,
        stops: cutOff(last.stops),
        sentence: { text: 'The process is gone. The snapshot is all that is left', tone: 'dead' },
        waits: [],
        snapshot: null,
      })
  }

  return {
    runs,
    answers,
    read: () => ({ moments: [...moments], prints: [...prints] }),
    add(run: LiveRun, options: Readonly<Record<string, unknown>>) {
      if (runs.some((recorded) => recorded.run === run)) return
      const graph = inspect(run.wizard)
      const titles = new Map(
        toFlowMap(graph).stops.map(({ step, title }) => [stopKey(step.path, step.id), title]),
      )
      const end = run.dispose
      const recorded: RecordedRun = {
        run,
        graph,
        titles,
        options,
        close() {
          recorded.isDisposed = true
          end()
        },
        isDisposed: false,
      }
      const index = runs.push(recorded) - 1
      Object.assign(run, { dispose: () => dispose(index) })
      // A resumed run has already logged that it was resumed.
      for (const event of run.log()) record(index, event)
      run.observe((event) => record(index, event))
    },
    print(text: string, isError: boolean) {
      if (prints.length >= LIMIT) return
      prints.push({ id: nextId++, after: moments.length, isError, text })
      onChange()
    },
    /** Forget what happened after a moment, and every run that is still going. */
    rewind(index: number) {
      this.stop()
      moments = moments.slice(0, index + 1)
      prints = prints.filter((print) => print.after <= index + 1)
    },
    stop() {
      for (const recorded of runs) if (!recorded.isDisposed) recorded.close()
    },
  }
}

export type Recorder = ReturnType<typeof createRecorder>
