/** The lines and stops of a map, without labels. */
import type { FlowMap, FlowMapTrack } from '@openwizard/core/inspect'
import { toFlowMap } from '@openwizard/core/inspect'
import type { FlowInfo } from './catalog'
import { keyOf } from './catalog'
import { mark, svg } from './dom'
import { GLYPH } from './icons'
import { stopKey, trackKey } from './keys'
import { isLit, type Path } from './path'

interface RailsView {
  /** Undefined shows the plan, with nothing lit. */
  readonly path: Path | undefined
  /** A second path, when two are compared. */
  readonly other?: Path | undefined
  /** Stops out of focus. */
  readonly faded?: ReadonlySet<string>
}

const isOptional = (track: FlowMapTrack) => Boolean(track.choice || track.loop)

export function createRails(map: FlowMap, radius: number) {
  const lines = map.tracks.map((track) => {
    const from = stopKey(track.path, track.from)
    const to = stopKey(track.path, track.to)
    const optional = isOptional(track)
    const element = svg('path', {
      class: optional ? 'track track-optional' : 'track',
      d: track.d,
      'data-track': trackKey(from, to),
    })
    return { from, to, optional, element }
  })
  const stops = map.stops.map((stop) => {
    const glyph = svg('path')
    const element = svg(
      'g',
      {
        class: 'stop',
        transform: `translate(${stop.x} ${stop.y})`,
        'data-end': stop.step.completes === true,
      },
      svg('circle', { r: radius }),
      glyph,
    )
    return { key: keyOf(stop), glyph, element }
  })
  const element = svg(
    'svg',
    {
      class: 'rails',
      width: map.width,
      height: map.height,
      viewBox: `0 0 ${map.width} ${map.height}`,
      'aria-hidden': 'true',
    },
    // Dashes under solid lines, and stops on top of both.
    ...lines.filter((line) => line.optional).map((line) => line.element),
    ...lines.filter((line) => !line.optional).map((line) => line.element),
    ...stops.map((stop) => stop.element),
  )

  const show = ({ path, other, faded }: RailsView) => {
    mark(element, 'data-live', path !== undefined)
    for (const { from, to, optional, element: line } of lines) {
      const one = path && isLit(path, from, to, optional)
      const two = other && isLit(other, from, to, optional)
      mark(line, 'data-lit', one || two || false)
      mark(line, 'data-only', other && one !== two ? (one ? 'a' : 'b') : undefined)
      mark(line, 'data-faded', faded?.has(from) || faded?.has(to) || false)
    }
    for (const { key, glyph, element: stop } of stops) {
      const kind = path ? (path.stops.get(key)?.kind ?? 'idle') : undefined
      // Two states do not fit into one circle. The columns beside the map show both.
      const both = other && (other.stops.has(key) || path?.stops.has(key)) ? 'lit' : kind
      const state = other ? both : kind
      mark(stop, 'data-state', state)
      mark(stop, 'data-faded', faded?.has(key) || false)
      const drawing = radius >= 7 && state && state !== 'idle' ? GLYPH[state] : undefined
      mark(glyph, 'd', drawing ?? '')
    }
  }
  return { element, show }
}

/** A map that fits a table cell, whatever the number of steps. */
export function createMini({ flow, steps }: FlowInfo, width: number, height: number) {
  const { lanes } = toFlowMap(flow.graph, { row: 1, lane: 1, direction: 'across' })
  const map = toFlowMap(flow.graph, {
    row: Math.min(11, width / steps.size),
    lane: Math.min(8, height / lanes),
    direction: 'across',
  })
  return createRails(map, 2.3)
}
