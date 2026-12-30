/**
 * Lane assignment for a flow map. Each step keeps the lane of the line that reaches it when it can,
 * so the main path runs straight and branches open to the side.
 * @internal
 */

import { groupLinks, type Link } from './map-order'

export interface RoutedLink extends Link {
  /** The lane the line runs in between the two stops. */
  readonly lane: number
}

export interface MapLanes {
  readonly laneOf: ReadonlyMap<string, number>
  readonly links: readonly RoutedLink[]
  readonly count: number
}

interface Span {
  readonly top: number
  readonly bottom: number
  readonly link: Link
}

/** What already occupies one lane. Rows are placed in turn, so both lists end with the lowest one. */
interface Lane {
  readonly stops: number[]
  readonly spans: Span[]
}

/** Lines may share a lane when they leave the same step or lead to the same one. */
function isFree(lane: Lane, link: Link, top: number, bottom: number): boolean {
  for (let i = lane.stops.length - 1; i >= 0; i--) {
    const stop = lane.stops[i] ?? 0
    if (stop <= top) break
    if (stop < bottom) return false
  }
  for (let i = lane.spans.length - 1; i >= 0; i--) {
    const span = lane.spans[i]
    if (!span || span.bottom <= top) break
    if (span.top < bottom && span.link.from !== link.from && span.link.to !== link.to) return false
  }
  return true
}

export function assignLanes(
  ids: readonly string[],
  rowOf: (id: string) => number,
  forward: readonly Link[],
): MapLanes {
  const incoming = groupLinks(forward, 'to')
  const pending = new Map<string, number>()
  const certain = new Map<string, number>()
  for (const { from, choice } of forward) {
    pending.set(from, (pending.get(from) ?? 0) + 1)
    if (!choice) certain.set(from, (certain.get(from) ?? 0) + 1)
  }
  const lanes: Lane[] = []
  const laneOf = new Map<string, number>()
  const links: RoutedLink[] = []
  /** The last step in each lane, while it still has lines to draw. */
  const open = new Map<number, string>()

  const laneAt = (index: number): Lane => {
    lanes[index] ??= { stops: [], spans: [] }
    return lanes[index]
  }
  const firstLane = (fits: (lane: Lane, index: number) => boolean): number => {
    let index = 0
    while (!fits(laneAt(index), index)) index++
    return index
  }
  const isReserved = (index: number, by?: string) => {
    const owner = open.get(index)
    return owner !== undefined && owner !== by && (pending.get(owner) ?? 0) > 0
  }

  for (const id of ids) {
    const row = rowOf(id)
    const into = incoming.get(id) ?? []
    // The leftmost lane is the main path. A chosen line leaves it to a certain one still to come.
    const straight = into
      .filter((link) => {
        if (link.choice && certain.get(link.from)) return false
        const lane = laneOf.get(link.from) ?? 0
        return open.get(lane) === link.from && isFree(laneAt(lane), link, rowOf(link.from), row)
      })
      .sort((a, b) => (laneOf.get(a.from) ?? 0) - (laneOf.get(b.from) ?? 0))[0]
    const nearest = into.reduce<Link | undefined>(
      (best, link) => (best && rowOf(best.from) >= rowOf(link.from) ? best : link),
      undefined,
    )
    const own = straight
      ? (laneOf.get(straight.from) ?? 0)
      : firstLane(
          (lane, index) =>
            !isReserved(index) &&
            (nearest ? isFree(lane, nearest, rowOf(nearest.from), row) : true) &&
            (lane.spans.at(-1)?.bottom ?? 0) <= row,
        )
    laneOf.set(id, own)

    for (const link of into) {
      const top = rowOf(link.from)
      const source = laneOf.get(link.from) ?? 0
      const free = (index: number) => isFree(laneAt(index), link, top, row)
      const lane = free(source)
        ? source
        : free(own)
          ? own
          : firstLane((_, index) => !isReserved(index, link.from) && free(index))
      laneAt(lane).spans.push({ top, bottom: row, link })
      links.push({ ...link, lane })
      pending.set(link.from, (pending.get(link.from) ?? 1) - 1)
      if (!link.choice) certain.set(link.from, (certain.get(link.from) ?? 1) - 1)
    }
    laneAt(own).stops.push(row)
    open.set(own, id)
  }
  return { laneOf, links, count: Math.max(1, lanes.length) }
}
