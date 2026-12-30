/** Which stops and lines are lit: by one case, by one route, or by many of them together. */
import type { Moment } from '../recorder'
import type { Route } from '../types'
import type { FlowInfo } from './catalog'
import { capital } from './dom'
import { trackKey } from './keys'
import { nextState, type StopState } from './words'

export interface Path {
  readonly stops: Map<string, StopState>
  /** Optional lines that something selected, by `trackKey`. */
  readonly tracks: Set<string>
}

const emptyPath = (): Path => ({ stops: new Map(), tracks: new Set() })

/** The map after some moments of a case. */
export function pathOfMoments({ steps, titles }: FlowInfo, moments: readonly Moment[]): Path {
  const path = emptyPath()
  for (const change of moments.flatMap((moment) => moment.changes)) {
    if ('reset' in change) {
      path.stops.clear()
      path.tracks.clear()
    } else if ('track' in change) path.tracks.add(change.track)
    else {
      const step = steps.get(change.stop)
      if (step)
        path.stops.set(change.stop, nextState(path.stops.get(change.stop), change, step, titles))
    }
  }
  return path
}

/** What a route selects at each step, in one phrase per step. */
export function outcomesOf(route: Route): Map<string, string> {
  const texts = new Map<string, string>()
  for (const { step, text } of route.choices) {
    const before = texts.get(step)
    texts.set(step, before ? `${before}, ${text}` : capital(text))
  }
  return texts
}

export function pathOfRoute(route: Route): Path {
  const path = emptyPath()
  const texts = outcomesOf(route)
  for (const step of route.steps)
    path.stops.set(step, { kind: 'lit', text: texts.get(step) ?? '', left: true })
  for (const [step, text] of texts)
    if (!path.stops.has(step)) path.stops.set(step, { kind: 'skipped', text })
  for (const track of route.tracks) path.tracks.add(track)
  return path
}

/** Everything that at least one of these routes touches. */
export function pathOfRoutes(routes: readonly Route[], count: (part: number) => string): Path {
  const path = emptyPath()
  const counts = new Map<string, number>()
  for (const route of routes) {
    for (const step of new Set(route.steps)) counts.set(step, (counts.get(step) ?? 0) + 1)
    for (const track of route.tracks) path.tracks.add(track)
  }
  for (const [step, part] of counts)
    path.stops.set(step, { kind: 'lit', text: count(part), left: true })
  return path
}

/** A line that always runs is lit by its two stops. An optional one has to be selected. */
export function isLit(
  { stops, tracks }: Path,
  from: string,
  to: string,
  isOptional: boolean,
): boolean {
  if (tracks.has(trackKey(from, to))) return true
  const target = stops.get(to)
  if (isOptional || !stops.get(from)?.left || !target) return false
  return target.kind !== 'skipped' || target.left === true
}

/** Two states say the same when a reader could not tell them apart. */
const isSame = (a: StopState | undefined, b: StopState | undefined) =>
  (a?.text ?? '') === (b?.text ?? '') && wasReached(a) === wasReached(b)

const wasReached = (state: StopState | undefined) =>
  state !== undefined && (state.kind !== 'skipped' || state.text === 'Timed out')

const outputOf = (state: StopState | undefined) => JSON.stringify(state?.returned?.value)

export interface Difference {
  readonly step: string
  /** `path` when the two went different ways, `value` when only the result differs. */
  readonly kind: 'path' | 'value'
}

/** The steps where two paths part, in map order. A route has no text for a step that just runs. */
export function compare(info: FlowInfo, a: Path, b: Path): Difference[] {
  const found: Difference[] = []
  for (const step of info.steps.keys()) {
    const [one, two] = [a.stops.get(step), b.stops.get(step)]
    const isRoute = one?.kind === 'lit' || two?.kind === 'lit'
    const isEqual = isRoute
      ? wasReached(one) === wasReached(two) && sameRoute(one, two)
      : isSame(one, two)
    if (!isEqual) found.push({ step, kind: 'path' })
    else if (!isRoute && outputOf(one) !== outputOf(two)) found.push({ step, kind: 'value' })
  }
  return found
}

const sameRoute = (one: StopState | undefined, two: StopState | undefined) =>
  one?.kind !== 'lit' || two?.kind !== 'lit' || one.text === two.text
