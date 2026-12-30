/**
 * The step table of `toMarkdown`: what starts each step, the hooks it runs and its limits. These
 * are the facts a map leaves out or shortens.
 * @internal
 */

import type { Group } from './groups'
import { limitNotes } from './map-notes'
import { code, table } from './markdown-text'
import { duration } from './mermaid-syntax'
import type { GraphRetry, ManifestStep } from './types'

/** Steps that lead to another one, by the kind of connection. */
interface Incoming {
  readonly next: string[]
  readonly route: string[]
  readonly other: string[]
}

export function stepTable(group: Group): string[] {
  const incoming = incomingOf(group)
  return table(
    ['Step', 'Starts when', 'Hooks', 'Limits and data'],
    [...group.nodes.values()].map((node) => [
      code(node.id),
      startText(node, incoming.get(node.id), group.nodes.size),
      // The event table already lists who waits for what.
      node.hooks
        .filter((hook) => !hook.startsWith('waitFor:'))
        .map(code)
        .join(', '),
      rules(node).join('<br>'),
    ]),
  )
}

/** Each connection is listed at the receiving end. A dependency is read from `needs` instead. */
function incomingOf(group: Group): Map<string, Incoming> {
  const incoming = new Map<string, Incoming>()
  for (const { from, to, kind } of group.edges) {
    if (from === null || kind === 'start' || kind === 'needs') continue
    const into = incoming.get(to) ?? { next: [], route: [], other: [] }
    incoming.set(to, into)
    if (kind === 'route' || kind === 'next') into[kind].push(code(from))
    else if (kind === 'fallback') into.other.push(`${code(from)} runs out of attempts`)
    else {
      const ms = group.nodes.get(from)?.timeout
      into.other.push(`${code(from)} times out${ms === undefined ? '' : ` after ${duration(ms)}`}`)
    }
  }
  return incoming
}

/** A router chooses the step. Its needs only hold it back. */
function startText(node: ManifestStep, into: Incoming | undefined, steps: number): string {
  const triggers = node.start ? ['The run starts'] : []
  const required = new Set<string>()
  const gates = new Set<string>()
  for (const need of Object.values(node.needs ?? {})) {
    const ids = need.steps.map(code)
    if (need.kind === 'all') for (const id of ids) required.add(id)
    else if (need.kind === 'any') gates.add(`First of ${ids.join(' or ')}`)
    else gates.add(`${ids.join(', ')} finishes or is skipped`)
  }
  if (into) {
    const { next, route, other } = into
    if (next.some((id) => !required.has(id))) triggers.push(`After ${next.join(' or ')}`)
    if (route.length)
      triggers.push(`Chosen by ${route.length === steps ? 'any step' : route.join(', ')}`)
    triggers.push(...other.map((cause) => `When ${cause}`))
  }
  const lines = [triggers.map((text, i) => (i ? `or ${lower(text)}` : text)).join(', ')]
  if (required.size) lines.push(`After ${[...required].join(' and ')}`)
  return [...lines, ...gates].filter(Boolean).join('<br>') || 'Never, because nothing leads here'
}

const lower = (text: string) => text.charAt(0).toLowerCase() + text.slice(1)

function rules(node: ManifestStep): string[] {
  const lines = limitNotes(node)
  if (node.retry) lines.push(backoffText(node.retry))
  if (node.idempotent) lines.push('Stable idempotency key')
  if (node.dynamicNext && !node.targets) lines.push('Picks any next step, no `targets` declared')
  for (const [alias, need] of Object.entries(node.needs ?? {})) {
    const steps = need.steps.map(code)
    const source =
      need.kind === 'any'
        ? `the first of ${steps.join(', ')}`
        : `${steps.join(', ')}${need.kind === 'optional' ? ' or `undefined`' : ''}`
    lines.push(`${code(`needs.${alias}`)} is ${source}`)
  }
  return lines
}

function backoffText(retry: GraphRetry): string {
  const { backoff, baseMs = 200, factor = 2, maxBackoffMs = 30_000, jitter } = retry
  const parts =
    backoff === 'exponential'
      ? [
          `Backoff exponential from ${duration(baseMs)}`,
          `factor ${factor}`,
          `cap ${duration(maxBackoffMs)}`,
        ]
      : [backoff ? `Backoff ${duration(backoff)}` : 'No delay between attempts']
  if (jitter !== undefined) parts.push(`jitter ${jitter}`)
  if (retry.when) parts.push('only if `when` allows it')
  return parts.join(', ')
}
