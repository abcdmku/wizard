/**
 * Child runs at an earlier moment. `replay` folds only a run's own events, so each child is
 * replayed with its own wizard, from the context its parent started it with.
 */

import { type AnyWizardDefinition, type RunEvent, replay } from '@openwizard/core'
import type { SnapshotLike } from '../types'
import type { ReplayState } from './replay-window'

/** Rebuild a snapshot from a replayed state and every event the panel had seen by then. */
export function withChildren(
  wizard: AnyWizardDefinition,
  state: ReplayState,
  events: readonly RunEvent[],
  path: readonly string[] = [],
): SnapshotLike {
  const children: Record<string, SnapshotLike> = {}
  const started = new Map<string, { readonly event: ChildStart; readonly at: number }>()
  events.forEach((event, at) => {
    if (!isChildStart(event) || !samePath(event.path, path)) return
    started.set(JSON.stringify([event.step, 'index' in event ? event.index : null]), { event, at })
  })
  for (const { event, at } of started.values()) {
    const child = childWizard(wizard, event.step)
    const address = childAddress(state, event)
    if (child === undefined || address === undefined) continue
    const childPath = [...path, event.step, ...('index' in event ? [String(event.index)] : [])]
    const snapshot = replayChild(child, event.context, events.slice(at + 1), childPath)
    if (snapshot !== undefined) children[address] = snapshot
  }
  return { state, children }
}

type ChildStart = Extract<RunEvent, { type: 'child.started' | 'step.eachChildStarted' }>

const isChildStart = (event: RunEvent): event is ChildStart =>
  event.type === 'child.started' || event.type === 'step.eachChildStarted'

const samePath = (a: readonly string[], b: readonly string[]): boolean =>
  a.length === b.length && a.every((segment, index) => segment === b[index])

function replayChild(
  wizard: AnyWizardDefinition,
  context: unknown,
  events: readonly RunEvent[],
  path: readonly string[],
): SnapshotLike | undefined {
  const own = events.filter((event) => samePath(event.path, path))
  // The panel opened after the child started, so the beginning is missing.
  if (own[0] !== undefined && own[0].seq !== 1) return undefined
  try {
    const state = replay(wizard, own.map(asRootEvent), { context })
    return withChildren(wizard, state, events, path)
  } catch {
    // An async or rejecting context boundary cannot be replayed. The parent's step still shows.
    return undefined
  }
}

/** To its own wizard, a child run is a root run. */
const asRootEvent = (event: RunEvent) => ({ ...event, path: [] }) as RunEvent

/** The wizard a child step runs. `AnyWizardDefinition` leaves its steps untyped. */
function childWizard(wizard: AnyWizardDefinition, id: string): AnyWizardDefinition | undefined {
  const steps = wizard.steps as Readonly<Record<string, { readonly child?: AnyWizardDefinition }>>
  return steps[id]?.child
}

/** Where a snapshot stores the child: under its step, or under the index and key of its item. */
function childAddress(state: ReplayState, event: ChildStart): string | undefined {
  const record = state.steps[event.step]
  if (record === undefined || record.status === 'idle') return undefined
  if (!('index' in event)) return event.step
  const key = record.each?.keys[event.index]
  if (key === undefined) return undefined
  return `@each/${encodeURIComponent(event.step)}/${event.index}/${encodeURIComponent(key)}`
}
