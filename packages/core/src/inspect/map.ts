/**
 * `toFlowMap(graph)` — the geometry of a flow map: one stop per step, in reading order, and the
 * line that connects each pair. Renderers draw the returned paths and put their own labels beside
 * the stops, so a page, a panel and an SVG file show the same map.
 *
 * @packageDocumentation
 */

import { type Group, groupByPath } from './groups'
import { assignLanes } from './map-lanes'
import { stepNotes } from './map-notes'
import { type Link, orderGroup } from './map-order'
import { title } from './mermaid'
import type { Manifest, ManifestStep } from './types'

/** Spacing and direction of a flow map. @public */
export interface FlowMapOptions {
  /** Distance between two stops along the line, in pixels. Defaults to 64. */
  readonly row?: number
  /** Distance between two parallel lines, in pixels. Defaults to 28. */
  readonly lane?: number
  /** `down` leaves room for a label beside every stop. `across` suits a wide, short map. */
  readonly direction?: 'down' | 'across'
  /** Run paths of child wizards to draw as a single stop, such as `[['shipping']]`. */
  readonly collapsed?: readonly (readonly string[])[]
}

/** A step and the position of its stop. @public */
export interface FlowMapStop {
  readonly step: ManifestStep
  /** The step's label, or its id written as words. */
  readonly title: string
  /** Short facts such as `Waits for order.paid`, `Retries 3 times` or `May skip`. */
  readonly notes: readonly string[]
  /** Steps of the child wizard that `collapsed` leaves out. */
  readonly hidden?: number
  readonly row: number
  readonly lane: number
  readonly x: number
  readonly y: number
}

/** A line between two stops of the same wizard. @public */
export interface FlowMapTrack {
  readonly path: readonly string[]
  readonly from: string
  readonly to: string
  /** Taken only when a hook, a timeout or a failure selects it. */
  readonly choice?: true
  /** Returns to an earlier step. */
  readonly loop?: true
  /** SVG path data. */
  readonly d: string
}

/** The rows a child wizard takes up, below the step that runs it. @public */
export interface FlowMapChild {
  readonly path: readonly string[]
  readonly name: string
  readonly firstRow: number
  readonly lastRow: number
  readonly lane: number
}

/** Stops, lines and child wizards of a flow map, measured from its top left corner. @public */
export interface FlowMap {
  readonly stops: readonly FlowMapStop[]
  readonly tracks: readonly FlowMapTrack[]
  readonly children: readonly FlowMapChild[]
  /** Number of parallel lines at the widest point. */
  readonly lanes: number
  readonly width: number
  readonly height: number
}

type Point = readonly [along: number, across: number]

/** Up to this many parallel lines are easy to follow, however many jumps there are. */
const EASY_LANES = 4

/** More parallel lines than this leave no room for the labels. */
const MAX_LANES = 8

/**
 * Lay out a manifest as a flow map. Steps read from the first to the last, a branch finishes
 * before the next one begins, and the main path stays in the first lane. A dependency that a
 * longer route already implies is not drawn; read it from `step.needs`.
 * @public
 */
export function toFlowMap(graph: Manifest, options: FlowMapOptions = {}): FlowMap {
  const { row = 64, lane = 28, direction = 'down' } = options
  const collapsed = new Set(options.collapsed?.map((path) => JSON.stringify(path)))
  const down = direction === 'down'
  const groups = groupByPath(graph)
  const stops: FlowMapStop[] = []
  const tracks: FlowMapTrack[] = []
  const children: FlowMapChild[] = []
  const at = ([along, across]: Point) =>
    down ? `${round(across)} ${round(along)}` : `${round(along)} ${round(across)}`
  const alongOf = (index: number) => (index + 0.5) * row
  const acrossOf = (index: number) => (index + 0.5) * lane
  let rows = 0
  let lanes = 1

  const isDrawn = (path: readonly string[]) => !collapsed.has(JSON.stringify(path))
  const countRows = (path: readonly string[]): number => {
    const group = groups.get(JSON.stringify(path))
    if (!group) return 0
    let total = group.nodes.size
    for (const node of group.nodes.values()) {
      const inner = [...path, node.id]
      if (node.child && isDrawn(inner)) total += countRows(inner)
    }
    return total
  }

  const place = (path: readonly string[], group: Group, firstLane: number): void => {
    const { ids, forward, loops } = orderGroup(group)
    const rowOf = new Map<string, number>()
    const hidden = new Map<string, number>()
    const nested: Array<() => void> = []
    // Reserve the rows of each child first. Its lanes depend on how many this wizard needs.
    for (const id of ids) {
      rowOf.set(id, rows++)
      const childPath = [...path, id]
      const child = groups.get(JSON.stringify(childPath))
      if (!child?.nodes.size) continue
      if (!isDrawn(childPath)) {
        hidden.set(id, countRows(childPath))
        continue
      }
      const firstRow = rows
      rows += countRows(childPath)
      const lastRow = rows - 1
      nested.push(() => {
        const end = rows
        rows = firstRow
        const childLane = firstLane + width
        const name = group.nodes.get(id)?.child?.name ?? id
        children.push({ path: childPath, name, firstRow, lastRow, lane: childLane })
        place(childPath, child, childLane)
        rows = end
      })
    }
    const find = (id: string) => rowOf.get(id) ?? 0
    // When most steps can jump ahead, or one step starts many others, the long lines share one
    // outer lane instead of taking a lane each.
    const direct = assignLanes(ids, find, forward)
    const wide = direct.count > MAX_LANES
    const isJump = (link: Link) => (wide || link.choice) && find(link.to) - find(link.from) > 1
    const far = forward.filter(isJump)
    const near = forward.filter((link) => !isJump(link))
    const dense = wide || (direct.count > EASY_LANES && far.length * 3 >= ids.length * 2)
    const routed = dense ? assignLanes(ids, find, near) : direct
    const jumps = dense ? far : []
    const outer = acrossOf(firstLane + routed.count)
    const width = routed.count + (loops.length + jumps.length ? 1 : 0)
    lanes = Math.max(lanes, firstLane + width)
    const laneOf = (id: string) => firstLane + (routed.laneOf.get(id) ?? 0)
    const point = (id: string): Point => [alongOf(find(id)), acrossOf(laneOf(id))]

    for (const id of ids) {
      const step = group.nodes.get(id)
      if (!step) continue
      const [along, across] = point(id)
      const [x, y] = down ? [across, along] : [along, across]
      const left = hidden.get(id)
      stops.push({
        step,
        title: title(step),
        notes: stepNotes(step, left),
        ...(left === undefined ? {} : { hidden: left }),
        row: find(id),
        lane: laneOf(id),
        x,
        y,
      })
    }
    for (const link of routed.links) {
      const d = line(point(link.from), point(link.to), acrossOf(firstLane + link.lane), row, at)
      tracks.push(track(path, link, d))
    }
    for (const link of jumps)
      tracks.push(track(path, link, around(point(link.from), point(link.to), outer, at)))
    for (const link of loops) {
      const d = around(point(link.from), point(link.to), outer, at)
      tracks.push({ ...track(path, link, d), loop: true })
    }
    for (const placeChild of nested) placeChild()
  }

  const root = groups.get('[]')
  if (root) place([], root, 0)
  stops.sort((a, b) => a.row - b.row)
  const size: Point = [rows * row, lanes * lane]
  const [height, width] = down ? size : [size[1], size[0]]
  return { stops, tracks, children, lanes, width, height }
}

function track(path: readonly string[], link: Link, d: string): FlowMapTrack {
  return { path, from: link.from, to: link.to, ...(link.choice ? { choice: true } : {}), d }
}

const round = (value: number) => Math.round(value * 10) / 10

type Write = (point: Point) => string

/** Straight along its lane, with one rounded diagonal wherever it changes lanes. */
function line(from: Point, to: Point, lane: number, row: number, at: Write): string {
  const parts = [`M${at(from)}`]
  // Both changes fit into a single gap when the stops are neighbours.
  if (to[0] - from[0] <= row && from[1] !== to[1])
    return parts.concat(shift(from, to, at), `L${at(to)}`).join('')
  if (from[1] !== lane) parts.push(shift(from, [from[0] + row, lane], at))
  if (to[1] !== lane) parts.push(shift([to[0] - row, lane], to, at))
  parts.push(`L${at(to)}`)
  return parts.join('')
}

function shift(from: Point, to: Point, at: Write): string {
  const gap = to[0] - from[0]
  const offset = to[1] - from[1]
  // Aim for 45 degrees, and leave a straight piece at both ends for the stop to sit on.
  const slope = Math.min(Math.abs(offset), gap * 0.5)
  const enter = from[0] + (gap - slope) / 2
  const leave = to[0] - (gap - slope) / 2
  const bend = Math.min(gap * 0.16, (gap - slope) / 2)
  const cut = bend / Math.max(slope, 1)
  const first: Point = [enter + slope * cut * 0.7, from[1] + offset * cut * 0.7]
  const last: Point = [leave - slope * cut * 0.7, to[1] - offset * cut * 0.7]
  return [
    `L${at([enter - bend, from[1]])}`,
    `Q${at([enter, from[1]])} ${at(first)}`,
    `L${at(last)}`,
    `Q${at([leave, to[1]])} ${at([leave + bend, to[1]])}`,
  ].join('')
}

/** Out to the shared outer lane, along it in either direction, and into the other stop's side. */
function around(from: Point, to: Point, lane: number, at: Write): string {
  const way = Math.sign(to[0] - from[0])
  const bend = Math.min(14, Math.abs(to[0] - from[0]) / 2, lane - Math.max(from[1], to[1]))
  return [
    `M${at(from)}`,
    `L${at([from[0], lane - bend])}`,
    `Q${at([from[0], lane])} ${at([from[0] + way * bend, lane])}`,
    `L${at([to[0] - way * bend, lane])}`,
    `Q${at([to[0], lane])} ${at([to[0], lane - bend])}`,
    `L${at(to)}`,
  ].join('')
}
