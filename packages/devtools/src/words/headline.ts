/** The answer at the top of the panel: what the run is doing, or why it stopped. */

import type { Manifest } from '@openwizard/core/inspect'
import {
  type ActiveStep,
  activeSteps,
  factsAt,
  messageOf,
  type Reading,
  type RunFacts,
  type StepFacts,
  type StepRef,
} from '../facts'
import { type FlowIndex, flowIndex } from '../flow-index'
import { stepKey } from '../types'
import { listOf } from './list'
import { deadlineSentence, stopState, waitedFor } from './step'
import { duration, until } from './time'

/** The colour of an area. Black is idle or dead, and white is finished. */
export type Tone = 'idle' | 'running' | 'waiting' | 'failed' | 'done'

export interface Headline {
  readonly tone: Tone
  readonly text: string
  readonly detail?: string
  /** The step the sentence is about. */
  readonly focus?: StepRef
}

export function toneOf(status: string): Tone {
  switch (status) {
    case 'running':
    case 'compensating':
      return 'running'
    case 'waiting':
      return 'waiting'
    case 'halted':
    case 'failed':
      return 'failed'
    case 'done':
      return 'done'
    default:
      return 'idle'
  }
}

export interface HeadlineOptions {
  readonly graph: Manifest | undefined
  readonly childPaths: readonly (readonly string[])[]
  readonly now: number | undefined
  /** The state is an earlier one, so a step about to start is not stuck. */
  readonly isPast: boolean
}

export function headlineOf(reading: Reading, options: HeadlineOptions): Headline {
  const { graph, childPaths } = options
  const run = factsAt(reading, [])
  if (run === undefined)
    return {
      tone: 'idle',
      text: 'No state yet',
      detail: 'The mirror is waiting for its first frame.',
    }
  const index = flowIndex(graph)
  const failed = failedStep(reading, childPaths)
  if (failed !== undefined || run.status === 'failed') return failure(run, failed, index)
  switch (run.status) {
    case 'idle':
      return idle(graph)
    case 'done':
      return finished(run)
    case 'cancelled':
      return { tone: 'idle', text: 'Cancelled', ...detail(run.terminal?.reason) }
    case 'compensating':
      return undoing(run, index)
    default:
      return active(run, activeSteps(reading, childPaths), index, options)
  }
}

const detail = (text: string | undefined) => (text ? { detail: text } : {})

function idle(graph: Manifest | undefined): Headline {
  const start = graph?.nodes.find((node) => node.start === true && node.path.length === 0)
  return {
    tone: 'idle',
    text: 'Ready to start',
    detail: 'Call run.start() to begin.',
    ...(start === undefined ? {} : { focus: { path: [], id: start.id } }),
  }
}

function finished(run: RunFacts): Headline {
  const { startedAt, updatedAt } = run
  const time = startedAt == null || updatedAt === undefined ? 0 : updatedAt - startedAt
  const steps = Object.values(run.steps).filter((step) => step.status === 'done')
  const last = steps.reduce<StepFacts | undefined>(
    (best, step) => ((step.completedSeq ?? 0) >= (best?.completedSeq ?? 0) ? step : best),
    undefined,
  )
  return {
    tone: 'done',
    text: time > 0 ? `Done in ${duration(time)}` : 'Done',
    ...detail(run.output === undefined ? undefined : `It returned ${JSON.stringify(run.output)}`),
    ...(last === undefined ? {} : { focus: { path: [], id: last.id } }),
  }
}

/** The step that halted its run, in the deepest run that has one. */
function failedStep(
  reading: Reading,
  childPaths: readonly (readonly string[])[],
): (StepRef & { readonly halted: boolean; readonly step: StepFacts }) | undefined {
  for (const path of [...childPaths].reverse().concat([[]])) {
    const run = factsAt(reading, path)
    if (run?.status !== 'halted' && (path.length > 0 || run?.status !== 'failed')) continue
    const step = Object.values(run.steps).find((candidate) => candidate.status === 'failed')
    if (step !== undefined) return { path, id: step.id, step, halted: run.status === 'halted' }
  }
  return undefined
}

function failure(run: RunFacts, failed: ReturnType<typeof failedStep>, index: FlowIndex): Headline {
  const id = failed?.id ?? run.failure?.step
  const path = failed?.path ?? []
  const message = messageOf(failed?.step.error) ?? run.failure?.error.message
  const name = id === undefined ? 'The run' : index.title(path, id)
  return {
    tone: 'failed',
    text: `${name} failed${message === undefined ? '' : `: ${message}`}`,
    ...detail(failed?.halted ? `The run has halted. Retry or skip ${name}.` : compensated(run)),
    ...(id === undefined ? {} : { focus: { path, id } }),
  }
}

function compensated(run: RunFacts): string | undefined {
  const failures = run.terminal?.compensation?.failures
  if (failures === undefined) return 'The run has ended.'
  return failures.length === 0
    ? 'The run undid its finished steps and ended.'
    : `The run ended, but ${listOf(failures.map((entry) => entry.step))} could not be undone.`
}

function undoing(run: RunFacts, index: FlowIndex): Headline {
  const step = Object.values(run.steps).find((candidate) => candidate.status === 'compensating')
  return {
    tone: 'running',
    text: step === undefined ? 'Undoing finished steps' : `Undoing ${index.title([], step.id)}`,
    ...detail(run.failure && `It failed: ${run.failure.error.message}`),
    ...(step === undefined ? {} : { focus: { path: [], id: step.id } }),
  }
}

function active(
  run: RunFacts,
  steps: readonly ActiveStep[],
  index: FlowIndex,
  { now, isPast }: HeadlineOptions,
): Headline {
  const kindOf = ({ path, id, step }: ActiveStep) => stopState(step, index.node(path, id))
  const waiting = steps.filter((step) => kindOf(step) === 'waiting')
  const working = steps.filter((step) => kindOf(step) !== 'waiting')

  const retrying = working.length === 1 && working[0] ? retry(working[0], index, now) : undefined
  if (retrying !== undefined) return retrying
  if (working[0] !== undefined) {
    const names = [...new Set(working.map(({ path, id }) => index.title(path, id)))]
    const text =
      names.length > 2
        ? `${names.length} steps are running`
        : `${listOf(names)} ${names.length === 1 ? 'is' : 'are'} running`
    return {
      tone: 'running',
      text,
      ...detail(inside(working[0], index) ?? otherWaits(waiting, undefined, index)),
      focus: working[0],
    }
  }
  const current = waiting.find(({ path, id }) => stepKey(path, id) === run.current) ?? waiting[0]
  if (current === undefined) return nothingActive(run, index, isPast)
  const rest = waiting.filter((step) => step !== current)
  const parts = [
    inside(current, index),
    timeout(current, index, now),
    otherWaits(rest, waitObject(current, index), index),
  ]
  return {
    tone: 'waiting',
    text: waitText(current, index, now),
    ...detail(parts.filter(Boolean).join(' ')),
    focus: current,
  }
}

function retry(
  { path, id, step }: ActiveStep,
  index: FlowIndex,
  now: number | undefined,
): Headline | undefined {
  if (step.retryAt === undefined && step.phase !== 'retrying') return undefined
  const when = step.retryAt === undefined ? undefined : until(step.retryAt, now)
  const message = messageOf(step.error)
  return {
    tone: 'running',
    text: `${index.title(path, id)} failed, trying again`,
    detail: `Attempt ${step.attempt + 1} starts ${when ?? 'soon'}.${message === undefined ? '' : ` The error was: ${message}`}`,
    focus: { path, id },
  }
}

/** The other waits. Items of a mapped child often wait for the `same` thing. */
function otherWaits(
  steps: readonly ActiveStep[],
  same: string | undefined,
  index: FlowIndex,
): string | undefined {
  const objects = steps.map((step) => waitObject(step, index))
  const others = [...new Set(objects.filter((object) => object !== same))]
  const twins = objects.length - objects.filter((object) => object !== same).length
  const parts = [
    twins > 0 && `${twins} ${twins === 1 ? 'other waits' : 'others wait'} for the same.`,
    others.length > 0 && `Also waiting for ${listOf(others)}.`,
  ].filter(Boolean)
  return parts.length === 0 ? undefined : parts.join(' ')
}

function waitObject({ path, id, step }: ActiveStep, index: FlowIndex): string {
  const node = index.node(path, id)
  const title = index.title(path, id)
  if (step.kind === 'view') return /form$/i.test(title) ? `the ${title}` : `the ${title} form`
  return node?.sleep === undefined ? waitedFor(node) : `${index.title(path, id)} to wake`
}

function waitText(current: ActiveStep, index: FlowIndex, now: number | undefined): string {
  const { path, id, step } = current
  if (index.node(path, id)?.sleep === undefined) return `Waiting for ${waitObject(current, index)}`
  const when = step.deadline === undefined ? undefined : until(step.deadline, now)
  return when === undefined ? 'Sleeping' : `Sleeping, wakes ${when}`
}

function timeout({ path, id, step }: ActiveStep, index: FlowIndex, now: number | undefined) {
  if (index.node(path, id)?.sleep !== undefined) return undefined
  return deadlineSentence(step, now)?.replace(/^It/, index.title(path, id))
}

/** Which child run a step belongs to: `Inside Pack.` or `Inside Batch, item 2.` */
function inside({ path }: StepRef, index: FlowIndex): string | undefined {
  if (path.length === 0) return undefined
  const names: string[] = []
  for (let depth = 0; depth < path.length; depth++) {
    const owner = path.slice(0, depth)
    const id = path[depth] ?? ''
    const isMapped = index.node(owner, id)?.each !== undefined
    names.push(`${index.title(owner, id)}${isMapped ? `, item ${path[++depth]}` : ''}`)
  }
  return `Inside ${names.join(', then ')}.`
}

/** The run is not finished, yet no step holds it: something else keeps the next step back. */
function nothingActive(run: RunFacts, index: FlowIndex, isPast: boolean): Headline {
  const held = Object.values(run.steps).find(
    (step) => step.status === 'idle' && step.pendingActivation === true,
  )
  if (held === undefined) return { tone: 'running', text: 'Between steps' }
  const name = index.title([], held.id)
  return {
    tone: isPast ? 'running' : toneOf(run.status),
    text: isPast ? `${name} is next` : `${name} is held back`,
    focus: { path: [], id: held.id },
  }
}
