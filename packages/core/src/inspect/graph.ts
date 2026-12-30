/**
 * `inspect(wizard)` — the wizard manifest: nodes, edges, JSON Schemas, prose, warnings and a
 * structural fingerprint, recursing into child wizards with `path`. Nothing here runs a hook.
 *
 * @packageDocumentation
 */

import type { AnyWizardDefinition } from '@openwizard/core'
import { isBoundary } from '../authoring/boundary'
import { analyze, type ManifestWarning } from '../authoring/compile'
import type { CompiledWizard } from '../authoring/compiled'
import { isRecord } from '../record'
import { fingerprint } from './fingerprint'
import { exclusiveJoinWarnings, skippedNeedWarnings } from './joins'
import { toJSONSchema } from './json-schema'
import { toNode } from './node'
import type { JSONSchema, Manifest, ManifestEdge, ManifestStep } from './types'

/**
 * Describe a wizard (compiles it if needed; throws `DEFINITION_INVALID` for a broken wizard).
 * Warnings include unreachable steps, blocked joins, a timeout or fallback target that needs the
 * step that starts it, navigation cycles and ambiguous sinks.
 * @public
 */
export function inspect(wizard: AnyWizardDefinition): Manifest {
  const { compiled, warnings } = analyze(wizard)
  const nodes: ManifestStep[] = []
  const edges: ManifestEdge[] = []
  const joinWarnings: ManifestWarning[] = []
  collect(compiled, [], nodes, edges, joinWarnings)
  const header = wizardHeader(compiled)
  return {
    ...header,
    ...(compiled.meta ? { meta: compiled.meta } : {}),
    fingerprint: fingerprint({ schemas: header.schemas, nodes, edges }),
    nodes,
    edges,
    warnings: [...warnings, ...joinWarnings],
  }
}

function collect(
  def: CompiledWizard,
  path: readonly string[],
  nodes: ManifestStep[],
  edges: ManifestEdge[],
  warnings: ManifestWarning[],
): void {
  const starts = new Set(def.start)
  const sinks = new Set(def.sinks)
  const raw = rawSteps(def)
  const children: Array<readonly [string, CompiledWizard]> = []
  for (const id of def.start) edges.push({ from: null, to: id, kind: 'start', path })
  for (const id of def.order) {
    const step = def.steps[id]
    if (step === undefined) continue
    const node = toNode(step, raw[id], {
      path,
      start: starts.has(id),
      sink: sinks.has(id),
      retry: def.policies.retry,
    })
    nodes.push(step.child ? { ...node, child: wizardHeader(step.child) } : node)
    if (step.next.kind === 'static') {
      for (const to of step.next.targets) edges.push({ from: id, to, kind: 'next', path })
    }
    for (const to of node.targets ?? []) edges.push({ from: id, to, kind: 'route', path })
    for (const [alias, need] of Object.entries(step.needs ?? {})) {
      for (const from of need.steps)
        edges.push({ from, to: id, kind: 'needs', alias, mode: need.kind, path })
    }
    if (step.fallback !== undefined) {
      edges.push({ from: id, to: step.fallback, kind: 'fallback', path })
    }
    if (step.waitTimeout !== undefined) {
      edges.push({ from: id, to: step.waitTimeout.next, kind: 'timeout', path })
    }
    if (step.child !== undefined) children.push([id, step.child])
  }
  warnings.push(...exclusiveJoinWarnings(def, path), ...skippedNeedWarnings(def, path))
  // A wizard's own nodes/edges come first, then its child wizards (in declaration order).
  for (const [id, child] of children) collect(child, [...path, id], nodes, edges, warnings)
}

/** The authoring step records of a compiled wizard (its `identity` is the wizard object). */
function rawSteps(def: CompiledWizard): Readonly<Record<string, unknown>> {
  const wizard: unknown = def.identity
  return isRecord(wizard) && isRecord(wizard.steps) ? wizard.steps : {}
}

/** Report each wizard in its own scope, without exposing bound services or functions. */
function wizardHeader(def: CompiledWizard) {
  const { autoRun, onFailure, concurrency, unmatchedEvents } = def.policies
  const hooks = [
    ...(def.output ? ['output'] : []),
    ...Object.keys(def.on ?? {}).map((name) => `on:${name}`),
    ...Object.keys(def.correlate ?? {}).map((name) => `correlate:${name}`),
  ]
  const wizard = isRecord(def.identity) ? def.identity : {}
  const declared = isRecord(wizard.events) ? wizard.events : {}
  const context = inputSchema(wizard.context)
  const events: Record<string, JSONSchema | undefined> = Object.create(null)
  for (const name of Object.keys(def.events)) events[name] = inputSchema(declared[name])
  return {
    name: def.name,
    version: def.version,
    ...(def.description !== undefined ? { description: def.description } : {}),
    schemas: { ...(context !== undefined ? { context } : {}), events },
    policies: {
      autoRun,
      onFailure,
      unmatchedEvents: { ...unmatchedEvents },
      ...(Number.isFinite(concurrency) ? { concurrency } : {}),
    },
    hooks,
  }
}

function inputSchema(value: unknown) {
  return isBoundary(value) ? toJSONSchema(value, 'input') : undefined
}
