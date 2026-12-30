/** What the reader can do for a run that waits or has stopped, and doing it. */
import type { AnyWizardDefinition, Run } from '@openwizard/core'
import type { JSONSchema, Manifest } from '@openwizard/core/inspect'
import { stopKey } from '../map/run-stops'
import { runAt } from './child-path'
import type { Moment, Wait } from './recorder'

export type Answer =
  | { readonly kind: 'event'; readonly event: string; readonly payload: unknown }
  | {
      readonly kind: 'form'
      readonly path: readonly string[]
      readonly step: string
      readonly input: unknown
    }
  | { readonly kind: 'skip'; readonly ms: number }
  | { readonly kind: 'retry'; readonly step: string }

export interface Suggestion {
  readonly label: string
  readonly answer: Answer
}

const asSchema = (value: unknown): JSONSchema | undefined =>
  typeof value === 'object' && value !== null ? (value as JSONSchema) : undefined

const FORMATS: Readonly<Record<string, string>> = {
  uri: 'https://example.com',
  email: 'ada@example.com',
  'date-time': '2026-01-01T12:00:00Z',
}

/** A value the schema accepts in the common cases. The reader can edit it before it is sent. */
export function sampleOf(schema: JSONSchema | undefined): unknown {
  if (!schema) return {}
  if ('default' in schema) return schema.default
  if ('const' in schema) return schema.const
  if (Array.isArray(schema.enum)) return schema.enum[0]
  const choices = schema.anyOf ?? schema.oneOf
  if (Array.isArray(choices)) return sampleOf(asSchema(choices[0]))
  switch (schema.type) {
    case 'string':
      return typeof schema.format === 'string' ? (FORMATS[schema.format] ?? 'example') : 'example'
    case 'number':
    case 'integer':
      return Math.max(1, Number(schema.minimum ?? Number(schema.exclusiveMinimum ?? 0) + 1))
    case 'boolean':
      return true
    case 'array':
      return schema.minItems ? [sampleOf(asSchema(schema.items))] : []
    default: {
      const required = Array.isArray(schema.required) ? schema.required : []
      return Object.fromEntries(
        Object.entries(asSchema(schema.properties) ?? {})
          .filter(([name]) => required.includes(name))
          .map(([name, property]) => [name, sampleOf(asSchema(property))]),
      )
    }
  }
}

export function span(ms: number): string {
  const units = [
    [86_400_000, 'day'],
    [3_600_000, 'hour'],
    [60_000, 'minute'],
    [1000, 'second'],
  ] as const
  const [size, name] = units.find(([size]) => ms >= size) ?? [1, 'ms']
  const count = Math.round(ms / size)
  return name === 'ms' ? `${count} ms` : `${count} ${name}${count === 1 ? '' : 's'}`
}

function eventSchema(graph: Manifest, path: readonly string[], event: string) {
  const owner = graph.nodes.find(
    (node) => stopKey(node.path, node.id) === JSON.stringify(path) && node.child,
  )
  const schemas = path.length === 0 ? graph.schemas : owner?.child?.schemas
  return asSchema(schemas?.events[event])
}

function forWait(
  wait: Wait,
  graph: Manifest,
  known: ReadonlyMap<string, unknown>,
  now: number,
): Suggestion[] {
  const suggestions: Suggestion[] = []
  if (wait.kind === 'event')
    for (const event of wait.events) {
      const payload = known.get(event) ?? sampleOf(eventSchema(graph, wait.path, event))
      suggestions.push({ label: `Send ${event}`, answer: { kind: 'event', event, payload } })
    }
  if (wait.kind === 'view') {
    const key = stopKey(wait.path, wait.step)
    const node = graph.nodes.find((node) => stopKey(node.path, node.id) === key)
    const input = known.get(key) ?? sampleOf(node?.input)
    const { path, step } = wait
    suggestions.push({ label: 'Submit the form', answer: { kind: 'form', path, step, input } })
  }
  if ('deadline' in wait && typeof wait.deadline === 'number' && wait.deadline > now) {
    const ms = wait.deadline - now
    suggestions.push({ label: `Let ${span(ms)} pass`, answer: { kind: 'skip', ms } })
  }
  return suggestions
}

/** What the reader can do about one stop at one moment. Empty unless the run needs something. */
export function suggest(
  moment: Moment,
  stop: string,
  graph: Manifest,
  known: ReadonlyMap<string, unknown>,
): readonly Suggestion[] {
  if (!moment.snapshot) return []
  if (moment.phase === 'halted' && moment.stops.get(stop)?.kind === 'failed') {
    const step = graph.nodes.find((node) => stopKey(node.path, node.id) === stop)
    if (step) return [{ label: 'Try again', answer: { kind: 'retry', step: step.id } }]
  }
  return moment.waits
    .filter((wait) => stopKey(wait.path, wait.step) === stop)
    .flatMap((wait) => forWait(wait, graph, known, moment.at))
}

/** Rejected answers are not errors here. The run reports them as events, and the story shows them. */
export async function give(
  run: Run<AnyWizardDefinition>,
  answer: Answer,
  advance: ((ms: number) => void) | undefined,
): Promise<void> {
  // Step and event names are only known at runtime, so the typed signatures do not apply.
  switch (answer.kind) {
    case 'event':
      await Reflect.apply(run.send, run, [answer.event, answer.payload])
      break
    case 'form': {
      const owner = runAt(run, answer.path)
      await Reflect.apply(owner.setInput, owner, [answer.step, answer.input])
      await owner.next()
      break
    }
    case 'skip':
      advance?.(answer.ms)
      break
    case 'retry':
      await Reflect.apply(run.retry, run, [answer.step])
  }
}
