/** Everything the step panel shows about one step, from a live, replayed or mirrored run. */

import type { Manifest, ManifestStep } from '@openwizard/core/inspect'
import { runAtPath } from '../children'
import { factsAt, type Reading, type RunFacts, type StepFacts, type StepRef } from '../facts'
import { flowIndex } from '../flow-index'
import { definitionPath } from '../graph/instances'
import { statusInfo } from '../status'
import type { RunSource } from '../types'
import { reasonCodes, reasonSentences } from '../words/reasons'
import { type StopState, stopState, stopText } from '../words/step'
import { needsOf, nextOf, type StepLink } from './links'

export interface StepView {
  readonly title: string
  readonly node: ManifestStep | undefined
  readonly step?: StepFacts
  readonly state: StopState
  /** The state in words, such as `Waiting for order.paid`. */
  readonly stateText: string
  /** What it received: the draft of a form, else the outputs of the steps it needs. */
  readonly input?: unknown
  /** Why it has not started, or why it was skipped. */
  readonly reasons: readonly string[]
  readonly needs: readonly StepLink[]
  readonly next: readonly StepLink[]
}

/** What to read a step from. `run` is the live run, and stays out while time travelling. */
export interface StepSource {
  readonly reading: Reading
  readonly graph: Manifest | undefined
  readonly run?: RunSource | undefined
}

export function readStep(source: StepSource, { path, id }: StepRef): StepView {
  const index = flowIndex(source.graph)
  const node = index.node(path, id)
  const run = factsAt(source.reading, path)
  const around = {
    title: index.title(path, id),
    node,
    state: 'idle' as const,
    stateText: 'Not started',
    needs: needsOf(source.graph, run, { path, id }),
    next: nextOf(source.graph, run, { path, id }),
  }
  if (run === undefined) return { ...around, reasons: [absence(source, path)] }
  const step = run.steps[id]
  if (step === undefined) return { ...around, reasons: [`This run has no step called ${id}.`] }
  const definition = source.graph === undefined ? undefined : definitionPath(source.graph, path)
  const edges = (source.graph?.edges ?? []).filter(
    (edge) => edge.to === id && edge.path.join('/') === definition?.join('/'),
  )
  const codes = codesOf(source.run, run, step, node, path)
  const info = statusInfo(step)
  return {
    ...around,
    step,
    state: stopState(info, node),
    stateText: stopText(info, node) || around.stateText,
    input: inputOf(run, step, node),
    reasons:
      step.status === 'failed'
        ? [afterFailure(run)]
        : reasonSentences(codes, step.status, { path, node, edges, index }),
  }
}

const afterFailure = (run: RunFacts) =>
  run.status === 'halted'
    ? 'The run has halted here. Retry the step, or skip it to go on.'
    : 'It has no attempts left.'

function inputOf(run: RunFacts, step: StepFacts, node: ManifestStep | undefined): unknown {
  if (step.input !== undefined || node?.needs === undefined) return step.input
  const received = Object.entries(node.needs).flatMap(([name, { steps }]) => {
    const from = steps.map((id) => run.steps[id]).find((need) => need?.status === 'done')
    return from?.output === undefined ? [] : [[name, from.output]]
  })
  return received.length === 0 ? undefined : Object.fromEntries(received)
}

function codesOf(
  live: RunSource | undefined,
  run: RunFacts,
  step: StepFacts,
  node: ManifestStep | undefined,
  path: readonly string[],
): readonly string[] {
  const scope = live === undefined ? undefined : runAtPath(live, path)
  return scope?.explain(step.id).reasons ?? reasonCodes(run, step, node)
}

/** Why the run that owns the step has no state. */
function absence({ reading, graph, run }: StepSource, path: readonly string[]): string {
  if (reading === undefined) return 'The mirror is waiting for its first frame.'
  const owner = flowIndex(graph).title(path.slice(0, -1), path.at(-1) ?? '')
  return run === undefined && !('children' in reading)
    ? `The mirror does not show what happens inside ${owner}.`
    : `${owner} has not started its child run.`
}
