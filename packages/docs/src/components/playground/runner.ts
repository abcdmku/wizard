/** Compiles the editor's files, runs them in the page and records what every run does. */
import { inspect, type Manifest } from '@openwizard/core/inspect'
import { createTestScheduler } from '@openwizard/core/testing'
import { type Answer, give } from './answers'
import { stringify } from './format'
import type { MonacoApi } from './monaco-setup'
import { createRecorder, type Moment, type Print, type Recorder } from './recorder'
import { hostModules, isWizard } from './sandbox-host'
import { linkAndImport, SandboxError } from './sandbox-link'
import { type CompiledFile, type Problem, transpileFiles } from './sandbox-transpile'
import { sourceLine } from './source-map'

export interface RunnerSnapshot {
  readonly status: 'idle' | 'compiling' | 'running' | 'done' | 'error'
  /** Changes when a recording starts over, so playback does too. */
  readonly recording: number
  readonly problems: readonly Problem[]
  /** The wizard the files define, even if nothing has run it yet. */
  readonly graph: Manifest | null
  /** The map of each recorded run. */
  readonly graphs: readonly Manifest[]
  readonly moments: readonly Moment[]
  readonly prints: readonly Print[]
  readonly answers: ReadonlyMap<string, unknown>
  /** The reader has taken over from `main.ts`. */
  readonly isAnswered: boolean
}

export const IDLE: RunnerSnapshot = {
  status: 'idle',
  recording: 0,
  problems: [],
  graph: null,
  graphs: [],
  moments: [],
  prints: [],
  answers: new Map(),
  isAnswered: false,
}

export interface PlaygroundRunner {
  subscribe(listener: () => void): () => void
  getSnapshot(): RunnerSnapshot
  /** Compile the files and draw the wizard they define, without running `entry`. */
  check(files: readonly string[], entry: string, api: MonacoApi): Promise<void>
  /** Compile and import the files, and record the runs they create. */
  run(files: readonly string[], api: MonacoApi): Promise<void>
  /** Continue from a recorded moment with something other than what `main.ts` did. */
  answer(moment: number, answer: Answer): Promise<void>
  dispose(): void
}

const TICK_MS = 100
const LEVELS = ['log', 'info', 'warn', 'error', 'debug'] as const

type Session = Pick<RunnerSnapshot, 'status' | 'recording' | 'problems' | 'graph' | 'isAnswered'>

/** The wizard with the most steps contains the others. */
function mainGraph(namespaces: ReadonlyMap<string, Readonly<Record<string, unknown>>>) {
  return [...namespaces.values()]
    .flatMap((exports) => Object.values(exports))
    .filter(isWizard)
    .map((wizard) => inspect(wizard))
    .reduce<Manifest | null>(
      (best, graph) => (best && best.nodes.length >= graph.nodes.length ? best : graph),
      null,
    )
}

function thrownProblem(error: unknown, modules: ReadonlyMap<string, CompiledFile>): Problem {
  const message = error instanceof Error ? error.message || error.name : String(error)
  if (!(error instanceof SandboxError) || error.file === undefined)
    return { message, kind: 'thrown' }
  const { file, line, column } = error
  const source = sourceLine(modules.get(file)?.map ?? '', line, column)
  return source === undefined
    ? { message, kind: 'thrown' }
    : { place: { file, line: source, column: 1 }, message, kind: 'thrown' }
}

/** The same steps, connections and texts, whatever else in the file changed. */
const isSameFlow = (a: Manifest | null | undefined, b: Manifest) =>
  JSON.stringify(a) === JSON.stringify(b)

export function createRunner(): PlaygroundRunner {
  const listeners = new Set<() => void>()
  let session: Session = IDLE
  let snapshot = IDLE
  let isFlushScheduled = false
  let isDisposed = false
  /** Counts compilations. A slow one stops as soon as a newer one starts. */
  let turn = 0
  let restoreConsole: (() => void) | undefined
  let ticking: ReturnType<typeof setInterval> | undefined

  const flush = () => {
    isFlushScheduled = false
    const { runs, answers } = recorder
    snapshot = { ...session, ...recorder.read(), graphs: runs.map(({ graph }) => graph), answers }
    for (const listener of listeners) listener()
  }
  const notify = () => {
    if (isFlushScheduled) return
    isFlushScheduled = true
    queueMicrotask(flush)
  }
  const update = (change: Partial<Session>) => {
    session = { ...session, ...change }
    notify()
  }
  let recorder: Recorder = createRecorder(notify)

  const capturePrints = (target: Recorder) => {
    // biome-ignore lint/suspicious/noConsole: the story shows what the reader's code prints
    const originals = LEVELS.map((level) => [level, console[level]] as const)
    for (const [level] of originals)
      console[level] = (...args: unknown[]) =>
        target.print(args.map((arg) => stringify(arg)).join(' '), level === 'error')
    restoreConsole = () => {
      for (const [level, original] of originals) console[level] = original
      restoreConsole = undefined
    }
  }

  const stop = () => {
    clearInterval(ticking)
    restoreConsole?.()
    recorder.stop()
  }

  const begin = (): Recorder => {
    stop()
    const next = createRecorder(() => next === recorder && notify())
    recorder = next
    update({ recording: session.recording + 1, isAnswered: false })
    return next
  }

  const check: PlaygroundRunner['check'] = async (files, entry, api) => {
    const mine = ++turn
    const { modules, problems } = await transpileFiles(api, files)
    if (isDisposed || mine !== turn) return
    update({ problems })
    if (problems.some(({ kind }) => kind === 'syntax')) return
    const definitions = new Map(
      [...modules].filter(([name]) => name !== entry).map(([name, { code }]) => [name, code]),
    )
    try {
      const graph = mainGraph(
        await linkAndImport(
          definitions,
          hostModules(() => undefined),
        ),
      )
      if (isDisposed || mine !== turn || !graph) return
      if (isSameFlow(session.graph ?? recorder.runs[0]?.graph, graph)) return
      // The recording shows a flow that no longer exists.
      begin()
      update({ status: 'idle', graph })
    } catch (error) {
      // A type error points at the mistake more closely than the error it leads to.
      if (!isDisposed && mine === turn && problems.length === 0)
        update({ problems: [thrownProblem(error, modules)] })
    }
  }

  const run: PlaygroundRunner['run'] = async (files, api) => {
    const mine = ++turn
    const target = begin()
    update({ status: 'compiling', problems: [] })
    const { modules, problems } = await transpileFiles(api, files)
    if (isDisposed || mine !== turn) return
    if (problems.some(({ kind }) => kind === 'syntax')) {
      update({ status: 'error', problems })
      return
    }
    update({ status: 'running', problems })
    capturePrints(target)
    const host = hostModules((created, options) => {
      if (isDisposed || target !== recorder) created.dispose()
      else target.add(created, options)
    })
    try {
      const code = new Map([...modules].map(([name, compiled]) => [name, compiled.code]))
      const graph = mainGraph(await linkAndImport(code, host))
      if (isDisposed || mine !== turn) return
      update({ status: 'done', ...(graph ? { graph } : {}) })
    } catch (error) {
      if (isDisposed || mine !== turn) return
      update({ status: 'error', problems: [...problems, thrownProblem(error, modules)] })
    }
  }

  const answer: PlaygroundRunner['answer'] = async (index, given) => {
    const target = recorder
    const { moments } = target.read()
    const moment = moments[index]
    const recorded = moment && target.runs[moment.run]
    if (!moment?.snapshot || !recorded) return
    const { scheduler } = recorded.options
    const advance =
      typeof scheduler === 'object' && scheduler ? Reflect.get(scheduler, 'advance') : 0
    const canAdvance = typeof advance === 'function'
    const isLatest = index === moments.length - 1 && !recorded.isDisposed
    update({ isAnswered: true })
    if (isLatest && (given.kind !== 'skip' || canAdvance)) {
      await give(recorded.run, given, (ms) => Reflect.apply(advance, scheduler, [ms]))
      return
    }
    // The run has moved on, so a second one starts from the snapshot and takes the other way.
    target.rewind(index)
    clearInterval(ticking)
    const clock = createTestScheduler({ now: moment.at })
    ticking = setInterval(() => clock.advance(TICK_MS), TICK_MS)
    const { store: _store, key: _key, ...options } = recorded.options
    const { wizard } = recorded.run
    if (!isWizard(wizard)) return
    const resumed = wizard.resume(JSON.parse(JSON.stringify(moment.snapshot)), {
      ...options,
      scheduler: clock,
      clock,
    })
    await give(resumed, given, clock.advance)
  }

  return {
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    getSnapshot: () => snapshot,
    check,
    run,
    answer,
    dispose() {
      isDisposed = true
      listeners.clear()
      stop()
    },
  }
}
