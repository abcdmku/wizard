/** Narrows hundreds of routes to the few a reader means, one decision at a time. */
import type { Route } from '../types'
import type { Address } from './address'
import type { FlowInfo } from './catalog'
import { capital } from './dom'
import { outcomesOf } from './path'

type Filter = Pick<Address, 'picks' | 'end' | 'query'>

const cache = new WeakMap<Route, ReadonlyMap<string, string>>()

function outcomesIn(route: Route): ReadonlyMap<string, string> {
  const before = cache.get(route)
  if (before) return before
  const outcomes = outcomesOf(route)
  cache.set(route, outcomes)
  return outcomes
}

/** A loop ends its route where it returns to, so the last step can be an earlier one. */
export const endOf = (route: Route) => route.steps.at(-1) ?? ''

export function endName({ titles }: FlowInfo, route: Route): string {
  const end = endOf(route)
  const name = titles.get(end) ?? end
  return route.steps.indexOf(end) < route.steps.length - 1
    ? `Returns to ${name}`
    : `Ends at ${name}`
}

const passes = (route: Route, { picks, end, query }: Filter, except?: string) => {
  const outcomes = outcomesIn(route)
  for (const [step, text] of picks) if (step !== except && outcomes.get(step) !== text) return false
  if (end && endOf(route) !== end) return false
  const words = query.toLowerCase().split(/\s+/).filter(Boolean)
  const title = `${route.id.split('/').at(-1)} ${route.title}`.toLowerCase()
  return words.every((word) => title.includes(word))
}

export const narrow = (info: FlowInfo, filter: Filter) =>
  info.routes.filter((route) => passes(route, filter))

export interface Option {
  readonly text: string
  /** Routes that remain when this outcome is chosen here and the other choices stay. */
  readonly count: number
}

/** The outcomes a reader can choose from, for each step where routes part. */
export function optionsOf(info: FlowInfo, filter: Filter): Map<string, readonly Option[]> {
  const all = new Map<string, Map<string, number>>()
  for (const route of info.routes)
    for (const [step, text] of outcomesIn(route)) {
      const options = all.get(step) ?? new Map<string, number>()
      if (!options.has(text)) options.set(text, 0)
      if (passes(route, filter, step)) options.set(text, (options.get(text) ?? 0) + 1)
      all.set(step, options)
    }
  const found = new Map<string, readonly Option[]>()
  for (const [step, options] of all)
    if (options.size > 1)
      found.set(
        step,
        [...options].map(([text, count]) => ({ text, count })),
      )
  return found
}

/** `payment.authorization.failed` is `authorization failed` when there is little room. */
function shortOutcome(title: string, text: string): string {
  const target = /goes to (.*)$/i.exec(text)?.[1]
  if (target) return `to ${target}`
  const event = /^Receives (.*)$/.exec(text)?.[1]
  if (event) return event.split('.').slice(-2).join(' ')
  const subject = title.replace(/^(Wait|Await)( for)? /, '')
  return `${subject} ${text.replace(/, then .*$/, '')}`.toLowerCase()
}

/** Say only what tells a route from the others in the list. */
export function shortTitles({ titles }: FlowInfo, routes: readonly Route[]): Map<Route, string> {
  const seen = new Map<string, Set<string>>()
  for (const route of routes)
    for (const [step, text] of outcomesIn(route)) {
      const texts = seen.get(step) ?? new Set()
      seen.set(step, texts.add(text))
    }
  const varies = (step: string) => {
    const reached = routes.every((route) => outcomesIn(route).has(step))
    return (seen.get(step)?.size ?? 0) > 1 || !reached
  }
  const deciding = new Set([...seen.keys()].filter(varies))
  return new Map(
    routes.map((route) => {
      const parts = [...outcomesIn(route)]
        .filter(([step]) => deciding.has(step))
        .map(([step, text]) => shortOutcome(titles.get(step) ?? step, text))
      return [route, capital(parts.join(', ')) || 'The only way through']
    }),
  )
}
