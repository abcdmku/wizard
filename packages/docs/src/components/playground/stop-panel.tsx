import type { Manifest } from '@openwizard/core/inspect'
import { toFlowMap } from '@openwizard/core/inspect'
import { type ReactNode, useEffect, useId, useMemo, useRef, useState } from 'react'
import { stopKey } from '../map/run-stops'
import type { Suggestion } from './answers'
import { explainStop } from './reasons'
import type { Moment } from './recorder'

interface StopPanelProps {
  readonly stop: string
  readonly graph: Manifest
  readonly moment: Moment | undefined
  readonly suggestions: readonly Suggestion[]
  readonly onAnswer: (suggestion: Suggestion) => void
  readonly onClose: () => void
}

const pretty = (value: unknown) =>
  typeof value === 'string' ? value : (JSON.stringify(value, null, 2) ?? String(value))

const inputOf = ({ answer }: Suggestion) =>
  answer.kind === 'event' ? answer.payload : answer.kind === 'form' ? answer.input : undefined

/** Edit what an event or a form carries, then send it to the run. */
function Sender({
  suggestion,
  onAnswer,
  children,
}: {
  readonly suggestion: Suggestion
  readonly onAnswer: (suggestion: Suggestion) => void
  /** The answers that carry nothing. */
  readonly children: ReactNode
}) {
  const id = useId()
  const [text, setText] = useState(() => pretty(inputOf(suggestion)))
  const [mistake, setMistake] = useState<string | null>(null)
  const send = () => {
    try {
      const value: unknown = JSON.parse(text)
      const { answer } = suggestion
      if (answer.kind === 'event')
        onAnswer({ ...suggestion, answer: { ...answer, payload: value } })
      if (answer.kind === 'form') onAnswer({ ...suggestion, answer: { ...answer, input: value } })
    } catch (error) {
      setMistake(error instanceof Error ? error.message : String(error))
    }
  }
  return (
    <div className="play-sender">
      <label htmlFor={id}>What it carries</label>
      <textarea
        id={id}
        value={text}
        spellCheck={false}
        rows={Math.min(6, text.split('\n').length)}
        onChange={(event) => setText(event.target.value)}
      />
      {mistake && <p role="alert">This is not valid JSON. {mistake}</p>}
      <div className="play-actions">
        <button type="button" className="button" onClick={send}>
          {suggestion.label}
        </button>
        {children}
      </div>
    </div>
  )
}

/** One stop at the moment on screen: its state, the reason for it, and what the reader can do. */
export function StopPanel({ stop, graph, moment, suggestions, onAnswer, onClose }: StopPanelProps) {
  const titles = useMemo(
    () =>
      new Map(
        toFlowMap(graph).stops.map(({ step, title }) => [stopKey(step.path, step.id), title]),
      ),
    [graph],
  )
  const node = graph.nodes.find((node) => stopKey(node.path, node.id) === stop)
  const state = moment?.stops.get(stop)
  const detail = moment?.details.get(stop)
  const senders = suggestions.filter((suggestion) => inputOf(suggestion) !== undefined)
  const others = suggestions
    .filter((suggestion) => inputOf(suggestion) === undefined)
    .map((suggestion) => (
      <button
        key={suggestion.label}
        type="button"
        className="button button-line"
        onClick={() => onAnswer(suggestion)}
      >
        {suggestion.label}
      </button>
    ))
  const [chosen, setChosen] = useState(0)
  const sender = senders[Math.min(chosen, senders.length - 1)]
  // On a phone the panel opens below the map.
  const panel = useRef<HTMLElement>(null)
  useEffect(() => {
    panel.current?.scrollIntoView({ block: 'nearest' })
  }, [])

  return (
    <section
      ref={panel}
      className="play-stop-panel"
      data-kind={state?.kind ?? 'idle'}
      aria-label="The selected step"
    >
      <button type="button" className="button button-line play-stop-close" onClick={onClose}>
        Back to events
      </button>
      <h2>{titles.get(stop) ?? node?.id}</h2>
      <p className="play-stop-state">
        {state?.text || (moment ? 'Not started' : node?.description)}
      </p>
      {moment &&
        explainStop(stop, moment, graph, titles).map((reason) => <p key={reason}>{reason}</p>)}
      {senders.length > 1 && (
        <div className="play-stop-choices">
          {senders.map((candidate, index) => (
            <button
              key={candidate.label}
              type="button"
              className="button button-line"
              aria-pressed={candidate === sender}
              onClick={() => setChosen(index)}
            >
              {candidate.label.replace(/^Send /, '')}
            </button>
          ))}
        </div>
      )}
      {sender ? (
        <Sender key={sender.label} suggestion={sender} onAnswer={onAnswer}>
          {others}
        </Sender>
      ) : (
        <div className="play-actions">{others}</div>
      )}
      {detail?.output !== undefined && <pre>{pretty(detail.output)}</pre>}
    </section>
  )
}
