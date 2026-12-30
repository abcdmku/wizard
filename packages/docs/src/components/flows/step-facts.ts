import type { JSONSchema, Manifest, ManifestEdge, ManifestStep } from '@openwizard/core/inspect'
import { stopKey } from '../map/run-stops'

/** A neighbour of a step, and what makes the run go between the two. */
export interface StepLink {
  readonly key: string
  readonly id: string
  readonly reason: string
}

/** The most certain connection between two steps wins. */
const RANK: Readonly<Record<ManifestEdge['kind'], number>> = {
  start: 0,
  next: 1,
  needs: 2,
  route: 3,
  timeout: 4,
  fallback: 5,
}

const samePath = (a: readonly string[], b: readonly string[]) =>
  a.length === b.length && a.every((part, index) => part === b[index])

const REASON: Readonly<Record<ManifestEdge['kind'], readonly [before: string, after: string]>> = {
  start: ['', ''],
  next: ['Always', 'Always'],
  needs: ['Uses its result', 'Uses this result'],
  route: ['If it picks this', 'If picked'],
  timeout: ['If it times out', 'On timeout'],
  fallback: ['If it keeps failing', 'After the last attempt'],
}

function reasonOf({ kind, mode }: ManifestEdge, side: 0 | 1): string {
  if (kind === 'needs' && mode === 'any') return 'First result wins'
  if (kind === 'needs' && mode === 'optional') return 'Even if skipped'
  return REASON[kind][side]
}

/** The steps directly before or after a step, each with the reason the run moves on. */
export function linksOf(
  graph: Manifest,
  step: ManifestStep,
  side: 'before' | 'after',
): readonly StepLink[] {
  const best = new Map<string, ManifestEdge>()
  for (const edge of graph.edges) {
    if (!samePath(edge.path, step.path)) continue
    const other = side === 'before' ? edge.from : edge.to
    const own = side === 'before' ? edge.to : edge.from
    if (own !== step.id || other === null) continue
    const known = best.get(other)
    if (!known || RANK[edge.kind] < RANK[known.kind]) best.set(other, edge)
  }
  return [...best].map(([id, edge]) => ({
    key: stopKey(step.path, id),
    id,
    reason: reasonOf(edge, side === 'before' ? 0 : 1),
  }))
}

/** Field names and types of a schema that describes an object. */
export function fieldsOf(schema: JSONSchema | undefined): ReadonlyArray<readonly [string, string]> {
  const properties = schema?.properties
  if (typeof properties !== 'object' || properties === null) return []
  return Object.entries(properties).map(([name, field]) => [name, typeName(field)])
}

function typeName(schema: unknown): string {
  if (typeof schema !== 'object' || schema === null) return 'any'
  if ('enum' in schema && Array.isArray(schema.enum)) return schema.enum.join(' or ')
  if ('const' in schema) return String(schema.const)
  if ('type' in schema && schema.type === 'array' && 'items' in schema)
    return `list of ${typeName(schema.items)}`
  if ('type' in schema) return String(schema.type)
  return 'any'
}
