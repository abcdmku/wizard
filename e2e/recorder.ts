/**
 * Stands in for `@openwizard/core` inside the test bundle, so the page can draw the path a case
 * really took. It uses the public API only and adds one listener to each run.
 */
import {
  type AnyWizardDefinition,
  defineWizard as define,
  type Run,
  type RunEvent,
} from '@openwizard/core'
import { formatTrace, traceLine } from '@openwizard/core/inspect'
import { changeReader } from './changes'
import type { StopKind } from './explorer/keys'

export * from '@openwizard/core'

/** What one event did to one step. The page turns it into words. */
export interface StopChange {
  readonly stop: string
  readonly kind: StopKind
  readonly attempt?: number
  readonly error?: string
  /** Why a step was skipped, or `undoing` while its compensation runs. */
  readonly reason?: string
  /** Steps that a routing step selected. */
  readonly to?: readonly string[]
  /** Values handed to the step itself: a form, an event or the context of a child. */
  readonly received?: Readonly<Record<string, unknown>>
  readonly returned?: { readonly value: unknown }
}

/** One thing that changed on the map. */
export type Change = StopChange | { readonly track: string } | { readonly reset: true }

/** Something the case handed to the run. */
export interface Sent {
  readonly kind: 'Context' | 'Form' | 'Event'
  readonly name: string
  readonly value: unknown
}

/** One line of the event log, and what it changed. */
export interface Moment {
  /** Time on the run's own clock since it began, such as `+1.250s`. */
  readonly at: string
  readonly text: string
  readonly changes: readonly Change[]
  readonly sent?: Sent
}

type LiveRun = Run<AnyWizardDefinition>
type Listener = (run: LiveRun, isNew: boolean) => void

/** The cases at work, by the name of their wizard. Two of the same name would share a map. */
const listeners = new Map<string, Listener>()

/** Call a case and record every run of its wizard. Cases of one wizard must not overlap. */
export async function watchCase(
  wizard: AnyWizardDefinition,
  work: () => Promise<string>,
  finish: (moments: readonly Moment[]) => void,
): Promise<string> {
  const moments: Moment[] = []
  // A case can also drive a child on its own. Only the workflow on the page has a map.
  listeners.set(wizard.name, (run, isNew) => {
    const { context } = run.getState()
    moments.push({
      at: '+0ms',
      text: isNew ? 'run created' : 'run resumed from its snapshot',
      changes: isNew ? [{ reset: true }] : [],
      ...(isNew ? { sent: { kind: 'Context', name: '', value: context } } : {}),
    })
    recordEvents(run, moments)
  })
  try {
    return await work()
  } finally {
    listeners.delete(wizard.name)
    finish(moments)
  }
}

function recordEvents(run: LiveRun, moments: Moment[]) {
  const read = changeReader()
  let origin: number | undefined
  let pending: Change[] = []
  run.observe((event) => {
    origin ??= event.at
    pending.push(...read(event))
    // Bookkeeping has no line of its own, so its changes join the next line.
    if (!formatTrace([event])) return
    const { at, path, text } = plainLine(event, origin)
    const sent = sentBy(event)
    moments.push({
      at,
      text: path.length ? `${path.join(' / ')}: ${text}` : text,
      changes: pending,
      ...(sent ? { sent } : {}),
    })
    pending = []
  })
}

/** `route done, next pay` reads better than an arrow. */
function plainLine(event: RunEvent, origin: number) {
  const line = traceLine(event, origin)
  return { ...line, text: line.text.replace(/ done -> /, ' done, next ').replace(' -> ', ' to ') }
}

function sentBy(event: RunEvent): Sent | undefined {
  if (event.type === 'input.changed' && !event.reset)
    return { kind: 'Form', name: String(event.step), value: event.patch }
  // A delivery to a child repeats the one its parent received.
  if (event.path.length) return undefined
  if (event.type === 'event.delivered' || event.type === 'event.buffered')
    return { kind: 'Event', name: String(event.event), value: event.payload }
  return undefined
}

export const defineWizard: typeof define = (options, build) => {
  const wizard = define(options, build)
  watch(wizard)
  return wizard
}

function watch(wizard: AnyWizardDefinition) {
  for (const [name, wrap] of Object.entries(factories)) {
    const original: unknown = Reflect.get(wizard, name)
    if (typeof original === 'function') Reflect.set(wizard, name, wrap(original, wizard))
  }
}

type Call = (...args: unknown[]) => unknown

function watched(isNew: boolean) {
  return (original: unknown): Call =>
    (...args) => {
      const result: unknown = Reflect.apply(original as Call, undefined, args)
      if (result instanceof Promise) return result.then((run) => report(run, isNew))
      return report(result as LiveRun, isNew)
    }
}

function report(run: LiveRun, isNew: boolean): LiveRun {
  listeners.get(run.wizard.name)?.(run, isNew)
  return run
}

const factories = {
  create: watched(true),
  createAsync: watched(true),
  resume: watched(false),
  resumeAsync: watched(false),
  provide:
    (original: unknown): Call =>
    (deps) => {
      const provided = Reflect.apply(original as Call, undefined, [deps]) as AnyWizardDefinition
      watch(provided)
      return provided
    },
  // The documented meaning of `run`, spelled out so its run passes through `createAsync` above.
  run:
    (_original: unknown, wizard: AnyWizardDefinition): Call =>
    async (...args) => {
      const create = Reflect.get(wizard, 'createAsync') as (...args: unknown[]) => Promise<LiveRun>
      const run = await create(...args)
      try {
        await run.start()
        return await run.awaitOutcome()
      } finally {
        run.dispose()
      }
    },
}
