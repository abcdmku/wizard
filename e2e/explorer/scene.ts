/** Works out what is on the map: a moment of one item, two items, or everything together. */
import type { Route, Run } from '../types'
import type { Address } from './address'
import { type FlowInfo, placeOf } from './catalog'
import { type Reach, reachOf } from './coverage'
import { narrow } from './decisions'
import { plural } from './dom'
import {
  compare,
  type Difference,
  type Path,
  pathOfMoments,
  pathOfRoute,
  pathOfRoutes,
} from './path'
import type { Player } from './player'
import { outcomeOf } from './results'

export interface Scene {
  readonly item: Run | Route | undefined
  readonly other: Run | Route | undefined
  readonly path: Path | undefined
  readonly otherPath: Path | undefined
  readonly differences: readonly Difference[]
  readonly reach: Reach
}

export const itemAt = ({ flow }: FlowInfo, place: string): Run | Route | undefined =>
  place ? flow.cases.find((item) => placeOf(item) === place) : undefined

function wholePath(info: FlowInfo, item: Run | Route): Path | undefined {
  if (item.kind === 'route') return pathOfRoute(item)
  const moments = outcomeOf(item)?.moments
  return moments?.length ? pathOfMoments(info, moments) : undefined
}

/** The part of a route that the replay has walked. */
function routeUntil(route: Route, position: number): Path {
  const path = pathOfRoute(route)
  if (position >= route.steps.length) return path
  const seen = new Set(route.steps.slice(0, position))
  for (const step of path.stops.keys()) if (!seen.has(step)) path.stops.delete(step)
  return path
}

export function readScene(info: FlowInfo, now: Address, player: Player): Scene {
  const item = itemAt(info, now.item)
  const other = item && itemAt(info, now.other)
  const reach = reachOf(info)
  const base = { item, other, reach, otherPath: undefined, differences: [] }
  if (item && other) {
    const [path, otherPath] = [wholePath(info, item), wholePath(info, other)]
    const differences = path && otherPath ? compare(info, path, otherPath) : []
    return { ...base, path, otherPath, differences }
  }
  const { moments, position } = player
  if (item?.kind === 'route') return { ...base, path: routeUntil(item, position) }
  if (item)
    return {
      ...base,
      path: moments.length ? pathOfMoments(info, moments.slice(0, position)) : undefined,
    }
  if (now.list === 'cases') return { ...base, path: reach.isEmpty ? undefined : reach.path }
  const left = narrow(info, now)
  const count = (part: number) =>
    part === left.length ? 'On every route' : `${part} of ${plural(left.length, 'route')}`
  const isNarrow = left.length < info.routes.length
  return { ...base, path: isNarrow ? pathOfRoutes(left, count) : undefined }
}

/** Both names without the words they share, so the part that differs fits above its column. */
export function sideNames({ item, other }: Scene): [string, string] {
  const nameOf = (one: Run | Route | undefined) =>
    one?.kind === 'run' ? one.title : `Route ${one?.id.split('/').at(-1)}`
  const [a, b] = [nameOf(item).split(', '), nameOf(other).split(', ')]
  const shared = a.findIndex((part, i) => part !== b[i])
  const start = Math.min(shared, b.length - 1)
  return shared < 0
    ? [a.join(', '), b.join(', ')]
    : [a.slice(start).join(', '), b.slice(start).join(', ')]
}

/** The heading above the notes on the map, which says what they are about. */
export function headingOf({ item, other, path }: Scene, list: Address['list']): string {
  if (item && other) return ''
  if (item?.kind === 'run') return path ? 'What happened' : 'What it does'
  if (item) return 'Outcome on this route'
  if (list === 'routes') return 'Choose an outcome'
  return path ? 'Reached by' : 'What it does'
}
