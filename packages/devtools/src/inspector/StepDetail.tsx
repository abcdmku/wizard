/**
 * One step in the order a reader asks: where it stands and why, what holds it, how often it has
 * tried, what went in and out, and which steps are around it. Every line is always there, so a run
 * that moves on changes the words and never their places.
 */

import type { Manifest } from '@openwizard/core/inspect'
import type { ReactElement, ReactNode } from 'react'
import { messageOf, type StepFacts, type StepRef } from '../facts'
import { flowIndex } from '../flow-index'
import { StateIcon } from '../graph/glyphs'
import { type GraphSelection, stepKey } from '../types'
import { ValueBox } from '../values/ValueBox'
import { phraseOf } from '../words/list'
import { activeSentence, attemptText, holdText, timeText } from '../words/step'
import type { StepLink } from './links'
import type { StepView } from './read-step'

export type SelectStep = (selection: GraphSelection) => void

export function StepDetail({
  view,
  at,
  graph,
  now,
  onSelect,
}: {
  readonly view: StepView
  readonly at: StepRef
  readonly graph: Manifest | undefined
  readonly now: number | undefined
  readonly onSelect?: SelectStep | undefined
}): ReactElement {
  const { step, node } = view
  const why = [step?.status === 'active' && activeSentence(step, node), ...view.reasons]
    .filter(Boolean)
    .join(' ')
  const origin = { step: at.id, path: at.path }
  const rules = phraseOf(flowIndex(graph).notes(at.path, at.id))
  return (
    <div className="owd-step" data-state={view.state}>
      <div className="owd-step-state">
        <p className="owd-step-now">{view.stateText}</p>
        <p className="owd-step-why" title={why || node?.description}>
          {why || node?.description}
        </p>
      </div>
      <dl className="owd-facts">
        <Fact name="Waits for">
          {(step && holdText(step, node, now)) || <None text="Nothing" />}
        </Fact>
        <Fact name="Error">
          <Problem step={step} />
        </Fact>
        <Fact name="Attempts">
          {(step && attemptText(step, node, now)) || <None text="None" />}
        </Fact>
        <Fact name="Time">{(step && timeText(step, now)) || <None text="Not started" />}</Fact>
      </dl>
      <div className="owd-values">
        <ValueBox
          label="Input"
          value={view.input}
          origin={{ ...origin, field: 'input' }}
          empty={node?.kind === 'view' || node?.needs ? 'Nothing yet' : 'It needs no other step'}
        />
        <ValueBox
          label="Output"
          value={step?.output}
          origin={{ ...origin, field: 'output' }}
          empty={step?.status === 'done' ? 'It returned nothing' : 'Nothing yet'}
        />
      </div>
      <dl className="owd-facts">
        <Links name="Needs" links={view.needs} empty="Nothing" onSelect={onSelect} />
        <Links name="Leads to" links={view.next} empty="The end" onSelect={onSelect} />
        {rules !== '' && <Fact name="Rules">{rules}</Fact>}
        {step?.idempotencyKey !== undefined && (
          <Fact name="Key">
            <code title="Idempotency key">{step.idempotencyKey}</code>
          </Fact>
        )}
        {why !== '' && node?.description !== undefined && (
          <Fact name="About">{node.description}</Fact>
        )}
      </dl>
    </div>
  )
}

function Fact({ name, children }: { readonly name: string; readonly children: ReactNode }) {
  return (
    <div>
      <dt>{name}</dt>
      <dd title={typeof children === 'string' ? children : undefined}>{children}</dd>
    </div>
  )
}

const None = ({ text }: { readonly text: string }) => <span className="owd-none">{text}</span>

/** The message on one line. An error that carries more opens on demand. */
function Problem({ step }: { readonly step: StepFacts | undefined }): ReactElement {
  const issues = step?.issues?.length ? step.issues : undefined
  const messages = [step?.error, ...(issues ?? [])].map(messageOf).filter(Boolean)
  if (step === undefined || (step.error === undefined && issues === undefined))
    return <None text="None" />
  const text = messages.join('. ') || 'It failed without a message'
  const rest = Object.keys(step.error ?? {}).filter((key) => !PLAIN.has(key))
  if (rest.length === 0 && issues === undefined)
    return (
      <span className="owd-problem" title={text}>
        {text}
      </span>
    )
  return (
    <details className="owd-problem">
      <summary title={text}>{text}</summary>
      <pre>{JSON.stringify(issues ?? step.error, null, 2)}</pre>
    </details>
  )
}

/** What every stored error has, and the panel already says in words. */
const PLAIN = new Set(['message', 'name', 'kind', 'at', 'attempt', 'stack', 'issues'])

function Links({
  name,
  links,
  empty,
  onSelect,
}: {
  readonly name: string
  readonly links: readonly StepLink[]
  readonly empty: string
  readonly onSelect: SelectStep | undefined
}): ReactElement {
  return (
    <Fact name={name}>
      {links.length === 0 ? (
        <None text={empty} />
      ) : (
        <ul className="owd-links">
          {links.map(({ path, id, title, state, hint }) => (
            <li key={id}>
              <StateIcon state={state} />
              {onSelect === undefined ? (
                <span>{title}</span>
              ) : (
                <button
                  type="button"
                  onClick={() => onSelect({ path, id, key: stepKey(path, id) })}
                >
                  {title}
                </button>
              )}
              {hint && <small> {hint}</small>}
            </li>
          ))}
        </ul>
      )}
    </Fact>
  )
}
