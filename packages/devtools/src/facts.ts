/**
 * One way to read a run, whatever it came from: a live snapshot, a replayed one or the state a
 * mirror received. Each run and child run becomes `RunFacts`, and each step `StepFacts`.
 */

import type { StepKind, StepStatus } from '@openwizard/core'
import { snapshotAtPath } from './children'
import { isProjectedState, type ProjectedState, type SnapshotLike, type StepPhase } from './types'

/** What a panel can draw. `undefined` until a mirror receives its first frame. */
export type Reading = SnapshotLike | ProjectedState | undefined

export interface StepFacts {
  readonly id: string
  readonly kind: StepKind
  readonly status: StepStatus
  readonly phase?: StepPhase
  readonly attempt: number
  readonly input?: unknown
  readonly output?: unknown
  readonly issues?: readonly unknown[]
  readonly error?: unknown
  readonly skipReason?: string
  readonly retryAt?: number
  readonly deadline?: number
  readonly enteredAt?: number
  readonly endedAt?: number
  readonly completedSeq?: number
  readonly idempotencyKey?: string
  readonly pendingActivation?: boolean
  readonly each?: { readonly keys: readonly string[]; readonly done: number }
  readonly child?: unknown
}

export interface RunFacts {
  readonly status: string
  readonly current: string | null
  readonly steps: Readonly<Record<string, StepFacts>>
  readonly output?: unknown
  readonly failure?: { readonly step?: string; readonly error: { readonly message: string } }
  readonly terminal?: {
    readonly reason?: string
    readonly compensation?: { readonly failures: readonly { readonly step: string }[] }
  }
  readonly startedAt?: number | null
  readonly updatedAt?: number
}

/** The run at `path`: the root for `[]`, else a child run that exists. */
export function factsAt(reading: Reading, path: readonly string[]): RunFacts | undefined {
  if (reading === undefined) return undefined
  return isProjectedState(reading)
    ? projectedAtPath(reading, path)
    : snapshotAtPath(reading, path)?.state
}

function projectedAtPath(
  root: ProjectedState,
  path: readonly string[],
): ProjectedState | undefined {
  let state = root
  for (let position = 0; position < path.length; position++) {
    const step = path[position]
    let child: unknown = step === undefined ? undefined : state.steps[step]?.child
    if (Array.isArray(child)) {
      const index = path[++position]
      child = index !== undefined && /^(0|[1-9]\d*)$/.test(index) ? child[Number(index)] : undefined
    }
    if (!isProjectedState(child)) return undefined
    state = child
  }
  return state
}

/** A step somewhere in the run or its children. */
export interface StepRef {
  readonly path: readonly string[]
  readonly id: string
}

export interface ActiveStep extends StepRef {
  readonly step: StepFacts
}

/** The steps that hold the run where it is. A step that runs a child stands back for the child's. */
export function activeSteps(
  reading: Reading,
  childPaths: readonly (readonly string[])[],
): readonly ActiveStep[] {
  const active: ActiveStep[] = []
  const owners = new Set<string>()
  for (const path of [[], ...childPaths]) {
    for (const step of Object.values(factsAt(reading, path)?.steps ?? {})) {
      if (step.status !== 'active') continue
      active.push({ path, id: step.id, step })
      for (let depth = 1; depth <= path.length; depth++)
        owners.add(JSON.stringify(path.slice(0, depth)))
    }
  }
  return active.filter(({ path, id }) => !owners.has(JSON.stringify([...path, id])))
}

/** The message of a stored or projected error. */
export function messageOf(error: unknown): string | undefined {
  if (typeof error !== 'object' || error === null || !('message' in error)) return undefined
  return typeof error.message === 'string' ? error.message : undefined
}
