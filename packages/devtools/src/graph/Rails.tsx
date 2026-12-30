/** The lines and stops of a flow map, without labels. */

import type { FlowMap, FlowMapTrack } from '@openwizard/core/inspect'
import type { ReactElement } from 'react'
import { stepKey } from '../types'
import type { StopState } from '../words/step'
import { Stop } from './glyphs'

const isOptional = (track: FlowMapTrack) => track.choice === true || track.loop === true

export function Rails({
  map,
  states,
  travelled,
  lit,
}: {
  readonly map: FlowMap
  /** State of each stop by step key. Absent for a map without a run. */
  readonly states: ReadonlyMap<string, StopState> | undefined
  readonly travelled: readonly FlowMapTrack[]
  /** The steps in focus. Absent when all of them are. */
  readonly lit: ReadonlySet<string> | undefined
}): ReactElement {
  const isLit = ({ path, from, to }: FlowMapTrack) =>
    lit === undefined || (lit.has(stepKey(path, from)) && lit.has(stepKey(path, to)))
  const line = (name: string, tracks: readonly FlowMapTrack[]) => (
    <path className={`owd-rail ${name}`} d={tracks.map((track) => track.d).join('')} />
  )
  const plan = (name: string, tracks: readonly FlowMapTrack[]) => (
    <>
      {line(`owd-rail-optional ${name}`, tracks.filter(isOptional))}
      {line(
        name,
        tracks.filter((track) => !isOptional(track)),
      )}
    </>
  )
  return (
    <svg
      className="owd-rails"
      style={{ width: map.width, height: map.height }}
      viewBox={`0 0 ${map.width} ${map.height}`}
      aria-hidden="true"
    >
      {lit &&
        plan(
          'owd-faded',
          map.tracks.filter((track) => !isLit(track)),
        )}
      {plan('', map.tracks.filter(isLit))}
      {travelled.filter(isLit).map((track) => (
        <path
          key={JSON.stringify([track.path, track.from, track.to])}
          className="owd-rail owd-rail-travelled"
          d={track.d}
        />
      ))}
      {map.stops.map(({ step, x, y }) => {
        const key = stepKey(step.path, step.id)
        return (
          <g
            key={key}
            className={lit && !lit.has(key) ? 'owd-stop owd-faded' : 'owd-stop'}
            data-state={states?.get(key)}
            data-end={step.completes && states === undefined ? '' : undefined}
            transform={`translate(${x} ${y})`}
          >
            <Stop state={states?.get(key)} />
          </g>
        )
      })}
    </svg>
  )
}
