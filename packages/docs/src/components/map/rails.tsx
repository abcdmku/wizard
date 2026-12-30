import type { FlowMapStop, FlowMapTrack } from '@openwizard/core/inspect'
import { isTravelled, type StopKind, type StopStates, stopKey } from './run-stops'

/** Drawn inside a 14px stop. Smaller stops show their state by colour alone. */
const GLYPH: Readonly<Partial<Record<StopKind, string>>> = {
  done: 'M-3 .2L-1 2.2L3 -2',
  failed: 'M-2.2 -2.2L2.2 2.2M2.2 -2.2L-2.2 2.2',
  running: 'M0 -7A7 7 0 0 1 7 0',
  retrying: 'M0 -7A7 7 0 0 1 7 0',
  waiting: 'M0 -3V.3L2 1.8',
  skipped: 'M-2.6 0H2.6',
  undone: 'M2.8 0H-2.8M-.8 -2.2L-3 0L-.8 2.2',
}
const GLYPH_RADIUS = 7

interface RailsProps {
  readonly tracks: readonly FlowMapTrack[]
  readonly stops: readonly FlowMapStop[]
  readonly live?: StopStates | undefined
  readonly faded?: ReadonlySet<string> | undefined
  readonly width: number
  readonly height: number
  readonly radius?: number
}

/** The lines and stops of a map, without labels. */
export function Rails({
  tracks,
  stops,
  live,
  faded,
  width,
  height,
  radius = GLYPH_RADIUS,
}: RailsProps) {
  const from = (track: FlowMapTrack) => stopKey(track.path, track.from)
  const to = (track: FlowMapTrack) => stopKey(track.path, track.to)
  const isFaded = (track: FlowMapTrack) => Boolean(faded?.has(from(track)) || faded?.has(to(track)))
  const isOptional = (track: FlowMapTrack) => Boolean(track.choice || track.loop)
  const draw = (className: string, belongs: (track: FlowMapTrack) => boolean) => (
    <path
      className={className}
      d={tracks
        .filter(belongs)
        .map((track) => track.d)
        .join('')}
    />
  )
  return (
    <svg
      className="rails"
      data-focused={faded?.size ? '' : undefined}
      width={width}
      height={height}
      viewBox={`0 0 ${width} ${height}`}
      aria-hidden="true"
    >
      {faded && draw('rail rail-optional rail-faded', (t) => isFaded(t) && isOptional(t))}
      {faded && draw('rail rail-faded', (t) => isFaded(t) && !isOptional(t))}
      {draw('rail rail-optional', (t) => !isFaded(t) && isOptional(t))}
      {draw('rail', (t) => !isFaded(t) && !isOptional(t))}
      {live && draw('rail rail-travelled', (t) => !isFaded(t) && isTravelled(live, from(t), to(t)))}
      {stops.map(({ step, x, y }) => {
        const key = stopKey(step.path, step.id)
        const kind = live?.get(key)?.kind
        const glyph = kind && radius >= GLYPH_RADIUS ? GLYPH[kind] : undefined
        return (
          <g
            key={key}
            className="stop"
            data-state={kind}
            data-end={step.completes && !live ? '' : undefined}
            data-faded={faded?.has(key) ? '' : undefined}
            transform={`translate(${x} ${y})`}
          >
            <circle r={radius} />
            {glyph && <path d={glyph} />}
          </g>
        )
      })}
    </svg>
  )
}
