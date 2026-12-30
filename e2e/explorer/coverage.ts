/** What the cases of a workflow reached together, and what none of them did. */
import type { Moment } from '../recorder'
import type { Run } from '../types'
import type { Choice, FlowInfo } from './catalog'
import { percent, plural } from './dom'
import { trackKey } from './keys'
import type { Path } from './path'
import { outcomeOf } from './results'

interface Reached {
  readonly stops: ReadonlySet<string>
  readonly tracks: ReadonlySet<string>
  /** `<step> <event>`, for every event a step received. */
  readonly events: ReadonlySet<string>
}

const known = new WeakMap<readonly Moment[], Reached>()

/** What one case touched. A recording never changes, so it is read once. */
function reachedBy(moments: readonly Moment[]): Reached {
  const before = known.get(moments)
  if (before) return before
  const stops = new Set<string>()
  const tracks = new Set<string>()
  const events = new Set<string>()
  for (const change of moments.flatMap((moment) => moment.changes)) {
    if ('track' in change) tracks.add(change.track)
    else if ('stop' in change) {
      if (change.kind !== 'skipped') stops.add(change.stop)
      for (const name of Object.keys(change.received ?? {}))
        if (name.startsWith('Event ')) events.add(trackKey(change.stop, name.slice(6)))
    }
  }
  const reached = { stops, tracks, events }
  known.set(moments, reached)
  return reached
}

const took = ({ tracks, events }: Reached, { step, event, track }: Choice) =>
  track ? tracks.has(track) : events.has(trackKey(step, event ?? ''))

export interface Reach {
  readonly path: Path
  readonly missedSteps: readonly string[]
  readonly missedChoices: readonly Choice[]
  /** Steps and declared choices that a case reached, out of all of them. */
  readonly covered: number
  readonly total: number
  readonly percent: number
  /** No case has finished yet, so nothing is known. */
  readonly isEmpty: boolean
}

interface Reading {
  readonly recorded: readonly (readonly Moment[])[]
  readonly reach: Reach
}

const readings = new WeakMap<FlowInfo, Reading>()

/** Several parts of a page ask for the same thing in one frame, so the last answer is kept. */
export function reachOf(info: FlowInfo): Reach {
  const recorded = info.runs.flatMap((item) => {
    const moments = outcomeOf(item)?.moments
    return moments?.length ? [moments] : []
  })
  if (!recorded.length) return nothing(info)
  const before = readings.get(info)
  const isSame =
    before?.recorded.length === recorded.length &&
    before.recorded.every((moments, i) => moments === recorded[i])
  if (before && isSame) return before.reach
  const reach = measure(info, recorded.map(reachedBy))
  readings.set(info, { recorded, reach })
  return reach
}

const nothing = ({ steps, flow }: FlowInfo): Reach => ({
  path: { stops: new Map(), tracks: new Set() },
  missedSteps: [...steps.keys()],
  missedChoices: [],
  covered: 0,
  total: steps.size + flow.coverage.total,
  percent: 0,
  isEmpty: true,
})

function measure(info: FlowInfo, all: readonly Reached[]): Reach {
  const path: Path = { stops: new Map(), tracks: new Set() }
  for (const [step] of info.steps) {
    const count = all.filter(({ stops }) => stops.has(step)).length
    if (count) path.stops.set(step, { kind: 'lit', text: plural(count, 'case'), left: true })
  }
  for (const { tracks } of all) for (const track of tracks) path.tracks.add(track)
  const missedSteps = [...info.steps.keys()].filter((step) => !path.stops.has(step))
  const missedChoices = info.choices.filter((choice) => !all.some((one) => took(one, choice)))
  const total = info.steps.size + info.choices.length
  const covered = total - missedSteps.length - missedChoices.length
  return {
    path,
    missedSteps,
    missedChoices,
    covered,
    total,
    percent: percent(covered, total),
    isEmpty: false,
  }
}

/** The cases that went through a step. Unknown until they have run. */
export const casesThrough = (info: FlowInfo, step: string): Run[] =>
  info.runs.filter((item) => {
    const moments = outcomeOf(item)?.moments
    return moments !== undefined && reachedBy(moments).stops.has(step)
  })
