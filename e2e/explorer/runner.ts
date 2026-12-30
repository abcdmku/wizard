/** The queue that runs cases in this tab. */
import type { Moment } from '../recorder'
import type { Run, Tests } from '../types'
import { flowOf } from './catalog'
import { announce, isSettled, type Outcome, outcomeOf, setOutcome } from './results'
import { settings } from './settings'

declare global {
  interface Window {
    tests?: Tests
  }
}

interface Job {
  readonly item: Run
  readonly times: number
  /** Comes back when the job is stopped before it starts. */
  readonly before: Outcome | undefined
}

/** What the last press of a run button did. */
interface Session {
  readonly items: readonly Run[]
  /** Not running, but not finished either. */
  readonly stoppedBy?: 'reader' | 'failure'
  readonly startedAt: number
  readonly endedAt?: number
  readonly latest?: Run
}

/** Work this long between two breaks, so the page can paint. */
const SLICE_MS = 10

let queue: Job[] = []
/** The recorder tells cases apart by the name of their wizard, so equal names take turns. */
const working = new Map<string, Run>()
let session: Session | undefined
let breakAt = 0

export const lastSession = () => session
export const isBusy = () => working.size > 0 || queue.length > 0

/** The wizards and their services load when the first case runs. */
let loading: Promise<Tests> | undefined
function loadTests(): Promise<Tests> {
  loading ??= new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'runtime.js'
    script.onload = () =>
      window.tests ? resolve(window.tests) : reject(new Error('runtime.js is empty.'))
    script.onerror = () => reject(new Error('Cannot load runtime.js. Run pnpm flows:ui again.'))
    document.head.append(script)
  })
  return loading
}

/** A timer waits at least 4ms once timers nest. A message does not. */
async function takeBreak() {
  if (performance.now() < breakAt) return
  await new Promise<void>((resolve) => {
    const { port1, port2 } = new MessageChannel()
    port1.onmessage = () => resolve()
    port2.postMessage(undefined)
  })
  breakAt = performance.now() + SLICE_MS
}

async function runOnce(item: Run): Promise<Outcome> {
  let start = performance.now()
  let moments: readonly Moment[] = []
  const outcome = (state: 'passed' | 'failed', text: string): Outcome => ({
    state,
    text,
    ms: performance.now() - start,
    moments,
  })
  try {
    const { suites, watchCase } = await loadTests()
    // The first case should not answer for the time it takes to load them all.
    start = performance.now()
    const recipe = suites[item.module]?.[item.index]
    if (recipe?.title !== item.title)
      throw new Error('This page is older than the tests. Run pnpm flows:ui again.')
    const text = await watchCase(
      recipe.wizard,
      () => recipe.run(),
      (recorded) => {
        moments = recorded
      },
    )
    return outcome('passed', text)
  } catch (error) {
    return outcome('failed', error instanceof Error ? error.message : String(error))
  }
}

async function work({ item, times }: Job) {
  let outcome: Outcome | undefined
  let passed = 0
  for (let i = 1; i <= times; i++) {
    const before = outcome ?? outcomeOf(item)
    setOutcome(item, {
      state: 'running',
      text: '',
      ms: 0,
      moments: before?.moments ?? [],
      ...(times > 1 ? { tries: { passed, failed: 0, total: times } } : {}),
    })
    outcome = await runOnce(item)
    if (outcome.state === 'failed') break
    passed++
    await takeBreak()
  }
  if (!outcome) return
  const failed = outcome.state === 'failed' ? 1 : 0
  setOutcome(item, {
    ...outcome,
    ...(times > 1 ? { tries: { passed, failed, total: times } } : {}),
  })
  if (failed && settings().stopOnFailure) stop('failure')
}

function pump() {
  while (working.size < settings().parallel) {
    const index = queue.findIndex((job) => !working.has(flowOf(job.item).flow.graph.name))
    const [job] = index < 0 ? [] : queue.splice(index, 1)
    if (!job) break
    const { name } = flowOf(job.item).flow.graph
    working.set(name, job.item)
    void work(job).then(async () => {
      working.delete(name)
      if (session) session = { ...session, latest: job.item }
      await takeBreak()
      pump()
    })
  }
  if (!isBusy() && session && !session.endedAt) session = { ...session, endedAt: performance.now() }
  announce()
}

/** Queue some cases. A case that is already waiting or running is not queued twice. */
export function run(items: readonly Run[], times = 1) {
  const wanted = items.filter((item) => {
    const before = outcomeOf(item)
    return !before || isSettled(before)
  })
  if (!wanted.length) return
  if (!isBusy()) session = { items: wanted, startedAt: performance.now() }
  else if (session) session = { ...session, items: [...session.items, ...wanted] }
  for (const item of wanted) {
    const before = outcomeOf(item)
    queue.push({ item, times, before })
    setOutcome(item, { state: 'queued', text: '', ms: 0, moments: before?.moments ?? [] })
  }
  pump()
}

/** Drop what has not started. A case at work finishes. */
export function stop(stoppedBy: 'reader' | 'failure' = 'reader') {
  if (!queue.length) return
  for (const { item, before } of queue) setOutcome(item, before)
  queue = []
  if (session) session = { ...session, stoppedBy }
}
