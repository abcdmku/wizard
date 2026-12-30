/**
 * Runs a real wizard for a demo. Every state change becomes a frame, and the frames play back at a
 * readable pace. Time is virtual, so a 48-hour deadline can pass when the reader asks for it.
 */
import type { AnyWizardDefinition, Run, Snapshot } from '@openwizard/core'
import { formatTrace, traceLine } from '@openwizard/core/inspect'
import { createTestScheduler, type TestScheduler } from '@openwizard/core/testing'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { actionsFor, type FlowAction, type FlowDemo } from './flow-demo'
import { readStops, type StopStates, stopKey } from './run-stops'

type Live = Run<AnyWizardDefinition>

export type RunPhase = 'idle' | 'running' | 'waiting' | 'halted' | 'done' | 'failed' | 'dead'

export interface LogLine {
  readonly id: number
  /** Time since the run started, such as `1.25s` or `48h`. */
  readonly at: string
  readonly text: string
  readonly isFault: boolean
}

/** When a step of the root wizard was at work, in milliseconds since the run started. */
export interface StepTime {
  readonly from: number
  readonly to: number | undefined
}

interface Frame {
  readonly phase: RunPhase
  readonly stops: StopStates
  readonly actions: readonly FlowAction[]
  readonly result: string | null
  readonly log: readonly LogLine[]
  readonly times: ReadonlyMap<string, StepTime>
}

interface Session {
  readonly run: Live
  readonly scheduler: TestScheduler
  readonly deps: unknown
  readonly startedAt: number
}

const TICK_MS = 100

const clockText = (ms: number) =>
  ms >= 3_600_000 ? `${Math.round(ms / 3_600_000)}h` : `${(ms / 1000).toFixed(2)}s`

/** `step.done` and `step.runStarted` already say this. */
const REPEATS: ReadonlySet<string> = new Set([
  'step.entered',
  'step.runSucceeded',
  'transition.committed',
])

function phaseOf(run: Live): RunPhase {
  const { status } = run.getState()
  if (status === 'compensating') return 'running'
  if (status === 'cancelled') return 'failed'
  return status
}

/** The stops a dead process was working at. Waits are safe, because nothing was running there. */
function cutOff(stops: StopStates): StopStates {
  return new Map(
    [...stops].map(([key, stop]) =>
      stop.kind === 'running' ? [key, { kind: 'failed', text: 'Interrupted' }] : [key, stop],
    ),
  )
}

function timesOf(run: Live, startedAt: number): ReadonlyMap<string, StepTime> {
  const times = new Map<string, StepTime>()
  for (const { id, enteredAt, endedAt } of Object.values(run.getState().steps)) {
    if (enteredAt === undefined) continue
    const to = endedAt === undefined ? undefined : endedAt - startedAt
    times.set(stopKey([], id), { from: enteredAt - startedAt, to })
  }
  return times
}

export function useFlowRun(demo: FlowDemo, frameMs = 300) {
  const [frame, setFrame] = useState<Frame | null>(null)
  const [isSettled, setSettled] = useState(true)
  const [clock, setClock] = useState(0)
  /** The time between a stopped process and the one that resumed its run. */
  const [outage, setOutage] = useState<StepTime | null>(null)
  const session = useRef<Session | null>(null)
  const saved = useRef<Snapshot<AnyWizardDefinition> | null>(null)
  const queue = useRef<Frame[]>([])
  const log = useRef<readonly LogLine[]>([])

  const note = useCallback((line: Omit<LogLine, 'id'>) => {
    log.current = [...log.current, { ...line, id: log.current.length }]
  }, [])

  const watch = useCallback(
    (active: Session) => {
      const { run, scheduler, startedAt } = active
      session.current = active
      const capture = () => {
        if (session.current !== active) return
        const state = run.getState()
        queue.current.push({
          phase: phaseOf(run),
          stops: readStops(run),
          actions: actionsFor(run, demo, scheduler.now(), scheduler.advance),
          result: state.status === 'done' ? JSON.stringify(state.output) : null,
          log: log.current,
          times: timesOf(run, startedAt),
        })
        setSettled(false)
      }
      run.observe((event) => {
        // An empty trace means the event is bookkeeping. The others repeat the line next to them.
        if (!formatTrace([event]) || REPEATS.has(event.type)) return
        const { text } = traceLine(event, startedAt)
        note({
          at: clockText(event.at - startedAt),
          text: text.replace(/ -> /g, ', next '),
          isFault: /failed/i.test(event.type),
        })
      })
      run.subscribe(capture)
      capture()
    },
    [demo, note],
  )

  const stop = useCallback(() => {
    session.current?.run.dispose()
    session.current = null
    queue.current = []
    log.current = []
    setOutage(null)
  }, [])

  const start = useCallback(() => {
    stop()
    saved.current = null
    const startedAt = Date.now()
    const scheduler = createTestScheduler({ now: startedAt })
    const deps = demo.deps?.()
    const run: Live = Reflect.apply(demo.wizard.create, demo.wizard, [
      demo.context,
      { scheduler, ...(deps === undefined ? {} : { deps }) },
    ])
    watch({ run, scheduler, deps, startedAt })
    void run.start()
  }, [demo, stop, watch])

  /** Drop the process. Only the snapshot survives. */
  const kill = useCallback(() => {
    const active = session.current
    if (!active) return
    saved.current = active.run.getSnapshot()
    active.run.dispose()
    queue.current = []
    const from = active.scheduler.now() - active.startedAt
    note({ at: clockText(from), text: 'process stopped', isFault: true })
    setOutage({ from, to: undefined })
    setSettled(true)
    setFrame(
      (last) =>
        last && {
          ...last,
          phase: 'dead',
          actions: [],
          stops: cutOff(last.stops),
          log: log.current,
        },
    )
  }, [note])

  const resume = useCallback(() => {
    const active = session.current
    if (!active || !saved.current) return
    const { scheduler, deps, startedAt } = active
    setOutage((last) => last && { ...last, to: scheduler.now() - startedAt })
    const run: Live = Reflect.apply(demo.wizard.resume, demo.wizard, [
      JSON.parse(JSON.stringify(saved.current)),
      { scheduler, ...(deps === undefined ? {} : { deps }) },
    ])
    note({
      at: clockText(scheduler.now() - startedAt),
      text: 'resumed from the snapshot',
      isFault: false,
    })
    watch({ run, scheduler, deps, startedAt })
  }, [demo, note, watch])

  // biome-ignore lint/correctness/useExhaustiveDependencies: a new demo must drop the old run
  useEffect(() => {
    const play = setInterval(() => {
      const next = queue.current.shift()
      if (next) setFrame(next)
      setSettled(queue.current.length === 0)
    }, frameMs)
    const tick = setInterval(() => {
      const active = session.current
      if (!active) return
      active.scheduler.advance(TICK_MS)
      const { status } = active.run.getState()
      // A finished or waiting run has nothing left to time, so the page stops re-rendering.
      if (status === 'running') setClock(active.scheduler.now() - active.startedAt)
    }, TICK_MS)
    return () => {
      clearInterval(play)
      clearInterval(tick)
      stop()
      setFrame(null)
    }
  }, [stop, demo, frameMs])

  return useMemo(
    () => ({
      phase: frame?.phase ?? ('idle' as const),
      stops: frame?.stops,
      actions: isSettled ? (frame?.actions ?? []) : [],
      result: frame?.result ?? null,
      log: frame?.log ?? [],
      times: frame?.times,
      snapshot: saved.current,
      clock,
      outage,
      start,
      kill,
      resume,
    }),
    [frame, isSettled, clock, outage, start, kill, resume],
  )
}
