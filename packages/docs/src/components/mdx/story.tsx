import { Fragment } from 'react'

interface Beat {
  readonly lane: 0 | 1
  readonly title: string
  readonly text: string
  readonly state?: 'failed'
}

interface StoryData {
  readonly lanes: readonly [string, string]
  readonly beats: readonly Beat[]
}

const stories = {
  crash: {
    lanes: ['Worker A', 'Worker B'],
    beats: [
      { lane: 0, title: 'A takes the lease', text: 'The store hands out token 41.' },
      { lane: 0, title: 'A saves version 1', text: '' },
      { lane: 0, title: 'A stops answering', text: 'Its lease runs out.', state: 'failed' },
      { lane: 1, title: 'B takes the lease', text: 'The store hands out token 42.' },
      { lane: 1, title: 'B resumes version 1', text: '' },
      {
        lane: 0,
        title: 'A wakes up and writes',
        text: 'The store refuses. Token 41 is old.',
        state: 'failed',
      },
      { lane: 1, title: 'B saves version 2', text: '' },
    ],
  },
  mirror: {
    lanes: ['Server', 'Browser'],
    beats: [
      { lane: 0, title: 'The run changes', text: 'It holds everything, secrets included.' },
      { lane: 0, title: 'The projection picks fields', text: 'Only what you listed goes out.' },
      { lane: 1, title: 'The mirror updates', text: 'Your components render again.' },
      { lane: 1, title: 'A person presses a button', text: 'The mirror sends a command.' },
      { lane: 0, title: 'The source checks it', text: 'Then the run changes, or it says no.' },
    ],
  },
} satisfies Record<string, StoryData>

const ROW = 52
const LANE = 26

/** Two parties and what passes between them, on the same lines as a flow map. */
export function Story({ name }: { readonly name: keyof typeof stories }) {
  const { lanes, beats }: StoryData = stories[name]
  const at = (index: number) => {
    const lane = beats[index]?.lane ?? 0
    return { x: 16 + lane * LANE, y: (index + 0.5) * ROW }
  }
  return (
    <figure className="story">
      <svg className="rails" width={LANE + 32} height={beats.length * ROW} aria-hidden="true">
        {beats.map((beat, index) => {
          const from = at(index)
          const next = beats.findIndex((other, i) => i > index && other.lane === beat.lane)
          const crosses = beats[index + 1] && beats[index + 1]?.lane !== beat.lane
          const to = at(index + 1)
          const half = (from.y + to.y) / 2
          const cross = `M${from.x} ${from.y}C${from.x} ${half} ${to.x} ${half} ${to.x} ${to.y}`
          return (
            <Fragment key={beat.title}>
              {crosses && <path className="rail rail-optional" d={cross} />}
              {next > 0 && <path className="rail" d={`M${from.x} ${from.y}V${at(next).y}`} />}
            </Fragment>
          )
        })}
        {beats.map((beat, index) => (
          <g
            key={beat.title}
            className="stop"
            data-state={beat.state}
            transform={`translate(${at(index).x} ${at(index).y})`}
          >
            <circle r={7} />
            {beat.state && <path d="M-2.2 -2.2L2.2 2.2M2.2 -2.2L-2.2 2.2" />}
          </g>
        ))}
      </svg>
      <ol>
        {beats.map((beat) => (
          <li key={beat.title}>
            <div>
              <strong>{beat.title}</strong>
              {beat.text && <span>{beat.text}</span>}
            </div>
            <em>{lanes[beat.lane]}</em>
          </li>
        ))}
      </ol>
    </figure>
  )
}
