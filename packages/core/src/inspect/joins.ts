/**
 * `EXCLUSIVE_JOIN`: a join with a plain need on alternative branches of one choice. At most one
 * of them runs, so the join is always skipped. Choices are a dynamic `next` with declared
 * `targets` (each target is an alternative) and an event wait with `timeout` (its `next` vs its
 * `timeout.next`). A dynamic `next` without declared targets may reach any step, which keeps the
 * analysis silent (no false positives).
 *
 * `SKIPPED_NEED`: the `timeout.next` or `fallback` target of a step has a plain need on that
 * step. A step that times out or falls back is skipped and has no output, so the target is
 * skipped too on the only path where that edge starts it.
 * @internal
 */

import type { ManifestWarning } from '../authoring/compile'
import type { CompiledStep, CompiledWizard, NeedSpec } from '../authoring/compiled'
import { declaredTargets } from './node'

export function exclusiveJoinWarnings(
  def: CompiledWizard,
  path: readonly string[],
): readonly ManifestWarning[] {
  const joins = []
  for (const id of def.order) {
    const needs = def.steps[id]?.needs
    if (!needs) continue
    const required = new Set<string>()
    for (const need of Object.values(needs)) {
      if (need.kind === 'all') for (const dep of need.steps) required.add(dep)
    }
    if (required.size > 1) joins.push({ id, deps: [...required] })
  }
  if (joins.length === 0) return []
  const warnings: ManifestWarning[] = []
  const warned = new Set<string>()
  for (const choice of def.order) {
    const step = def.steps[choice]
    const alternatives = step === undefined ? [] : alternativesOf(step)
    if (alternatives.length < 2) continue
    const outside = reach(def, def.start, choice)
    // The branch each step belongs to exclusively (reached from exactly one alternative).
    const branch = new Map<string, number>()
    for (const [i, alt] of alternatives.entries()) {
      for (const id of reach(def, alt, choice)) {
        if (outside.has(id)) continue
        if (branch.has(id)) {
          branch.delete(id)
          outside.add(id)
        } else branch.set(id, i)
      }
    }
    for (const { id: join, deps } of joins) {
      if (warned.has(join)) continue
      const exclusive = deps.filter((dep) => branch.has(dep))
      if (new Set(exclusive.map((dep) => branch.get(dep))).size < 2) continue
      warned.add(join)
      warnings.push({
        code: 'EXCLUSIVE_JOIN',
        message: `'${join}' requires ${exclusive.map((d) => `'${d}'`).join(', ')}, but '${choice}' selects only one. Use needs: { result: { any: [...] } }.`,
        step: join,
        path,
      })
    }
  }
  return warnings
}

export function skippedNeedWarnings(
  def: CompiledWizard,
  path: readonly string[],
): readonly ManifestWarning[] {
  const warnings: ManifestWarning[] = []
  function check(source: string, target: string, cause: string) {
    if (target === source) return
    const needs = Object.values(def.steps[target]?.needs ?? {})
    if (!needs.some((need) => requires(need, source))) return
    warnings.push({
      code: 'SKIPPED_NEED',
      message: `When '${source}' ${cause}, '${target}' skips because it needs the missing output. Use { optional: ${source} } and handle undefined, or remove the need.`,
      step: target,
      path,
    })
  }
  for (const source of def.order) {
    const step = def.steps[source]
    if (step?.waitTimeout) check(source, step.waitTimeout.next, 'times out')
    if (step?.fallback !== undefined) check(source, step.fallback, 'falls back')
  }
  return warnings
}

/** Whether the need is unmet whenever `producer` is skipped. */
function requires(need: NeedSpec, producer: string): boolean {
  if (need.kind === 'all') return need.steps.includes(producer)
  return need.kind === 'any' && need.steps.every((id) => id === producer)
}

/** Entry sets of the alternative branches of a choice step (none for other steps). */
function alternativesOf(step: CompiledStep): readonly (readonly string[])[] {
  const targets = declaredTargets(step)
  if (targets !== undefined) return targets.map((t) => [t])
  if (step.waitTimeout === undefined) return []
  const onEvent = step.next.kind === 'static' ? step.next.targets : []
  return onEvent.length > 0 ? [onEvent, [step.waitTimeout.next]] : []
}

/** Steps reachable from an entry without passing through the choice. */
function reach(def: CompiledWizard, from: readonly string[], avoid: string): Set<string> {
  const seen = new Set(from)
  seen.delete(avoid)
  for (const id of seen) {
    const step = def.steps[id]
    if (!step) continue
    if (step.next.kind !== 'none') {
      if (!step.next.targets) return new Set(def.order)
      for (const to of step.next.targets) if (to !== avoid) seen.add(to)
    }
    for (const to of def.feeds[id] ?? []) if (to !== avoid) seen.add(to)
    for (const to of [step.waitTimeout?.next, step.fallback]) {
      if (to !== undefined && to !== avoid) seen.add(to)
    }
  }
  return seen
}
