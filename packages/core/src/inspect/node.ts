/**
 * One manifest node from a compiled step (structure, hooks, policies) and its authoring record
 * (JSON Schemas of its boundaries).
 * @internal
 */

import { isBoundary } from '../authoring/boundary'
import { isStepRecord } from '../authoring/compile/shared'
import type { CompiledStep, RetryPolicy } from '../authoring/compiled'
import { isRunAdapter, RUN_ADAPTER } from '../authoring/run-adapter'
import type { AnyStep } from '../authoring/types'
import { toJSONSchema } from './json-schema'
import type { GraphRetry, JSONSchema, ManifestStep } from './types'

/** Where a step sits: its wizard's path, whether it is an entry, and the wizard's default retry. */
interface NodeSite {
  readonly path: readonly string[]
  readonly start: boolean
  readonly sink: boolean
  readonly retry: RetryPolicy | undefined
}

export function toNode(step: CompiledStep, raw: unknown, site: NodeSite): ManifestStep {
  const record = isStepRecord(raw) ? raw : undefined
  const timeout = step.timeoutMs ?? step.waitTimeout?.afterMs
  const targets = declaredTargets(step)
  const waitsFor = Object.keys(step.hooks.waitFor ?? {})
  const retry =
    record?.config.run !== undefined || step.child !== undefined
      ? (step.retry ?? site.retry)
      : undefined
  // Keep absent fields out of the serialized manifest without allocating a spread per flag.
  const node: { -readonly [K in keyof ManifestStep]: ManifestStep[K] } = {
    id: step.id,
    kind: step.kind,
    path: site.path,
    hooks: hookNames(step, record),
  }
  if (step.label !== undefined) node.label = step.label
  if (step.description !== undefined) node.description = step.description
  if (step.meta) node.meta = step.meta
  if (step.needs) node.needs = step.needs
  if (step.each) {
    const { concurrency, key } = step.each
    node.each = {
      ...(Number.isFinite(concurrency) ? { concurrency } : {}),
      ...(key ? { keyed: true } : {}),
    }
  }
  if (step.sleep !== undefined) node.sleep = typeof step.sleep === 'number' ? step.sleep : 'dynamic'
  if (step.fallback !== undefined) node.fallback = step.fallback
  if (timeout !== undefined) node.timeout = timeout
  if (step.next.kind === 'dynamic') node.dynamicNext = true
  if (targets) node.targets = targets
  if (site.start) node.start = true
  const { input, output } = schemasOf(record)
  if (input) node.input = input
  if (output) node.output = output
  if (waitsFor.length) node.waitsFor = waitsFor
  if (site.sink) node.completes = true
  if (step.hooks.compensate) node.compensable = true
  if (step.idempotent) node.idempotent = true
  if (retry) node.retry = retryFacts(retry)
  return node
}

/** Declared targets of a dynamic `next`, or `undefined`. */
export function declaredTargets(step: CompiledStep): readonly string[] | undefined {
  return step.next.kind === 'dynamic' ? step.next.targets : undefined
}

/** Compiled adapter names → the names the author wrote. */
const AUTHORING_NAMES: Readonly<Record<string, string>> = {
  childContext: 'context',
  childDeps: 'deps',
  childOutput: 'output',
}

function hookNames(step: CompiledStep, record: AnyStep | undefined): string[] {
  const hooks: string[] = []
  for (const [name, hook] of Object.entries(step.hooks)) {
    if (hook === undefined) continue
    if (name === 'run' && record?.config.run === undefined) continue
    if (name === 'on' || name === 'waitFor') {
      for (const event of Object.keys(step.hooks[name] ?? {})) hooks.push(`${name}:${event}`)
    } else hooks.push(AUTHORING_NAMES[name] ?? name)
  }
  if (step.each !== undefined) hooks.push('each')
  if (step.each?.key !== undefined) hooks.push('key')
  if (typeof step.sleep === 'function') hooks.push('sleep')
  return hooks
}

/** JSON Schemas of the boundaries a step declares (a view's `input`, an `output` or run adapter). */
function schemasOf(record: AnyStep | undefined): {
  readonly input?: JSONSchema | undefined
  readonly output?: JSONSchema | undefined
} {
  if (record === undefined) return {}
  const config = record.config
  if (record.kind === 'view') {
    return isBoundary(config.input)
      ? { input: toJSONSchema(config.input, 'input'), output: toJSONSchema(config.input, 'output') }
      : {}
  }
  const output =
    config.output ?? (isRunAdapter(config.run) ? config.run[RUN_ADAPTER].output : undefined)
  const schema = isBoundary(output) ? toJSONSchema(output, 'output') : undefined
  if (schema === undefined) return {}
  return {
    output:
      config.each === undefined
        ? schema
        : { $schema: 'https://json-schema.org/draft/2020-12/schema', type: 'array', items: schema },
  }
}

function retryFacts(policy: RetryPolicy): GraphRetry {
  const { when, ...values } = policy
  return when ? { ...values, when: true } : values
}
