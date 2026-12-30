import { type FlowMapStop, type Manifest, toFlowMap } from '@openwizard/core/inspect'
import { type ReactNode, useMemo } from 'react'
import { stopKey } from '../map/run-stops'
import { fieldsOf, linksOf, type StepLink } from './step-facts'

interface PanelProps {
  readonly graph: Manifest
  readonly selected: string | null
  readonly onSelect: (key: string | null) => void
}

/** What a selected step does and where it leads. Without one, what to know about the whole flow. */
export function StepPanel({ graph, selected, onSelect }: PanelProps) {
  const stops = useMemo(
    () =>
      new Map(toFlowMap(graph).stops.map((stop) => [stopKey(stop.step.path, stop.step.id), stop])),
    [graph],
  )
  const stop = selected === null ? undefined : stops.get(selected)
  const links = (items: readonly StepLink[]) => (
    <ul>
      {items.map(({ key, id, reason }) => (
        <li key={key}>
          <button type="button" onClick={() => onSelect(key)}>
            {stops.get(key)?.title ?? id}
          </button>
          {reason && <span>{reason}</span>}
        </li>
      ))}
    </ul>
  )
  return (
    <aside className="step-panel" aria-label={stop ? 'Selected step' : 'Overview'}>
      {stop ? (
        <Step stop={stop} graph={graph} links={links} onClose={() => onSelect(null)} />
      ) : (
        <Overview stops={[...stops.values()]} links={links} />
      )}
    </aside>
  )
}

type Links = (items: readonly StepLink[]) => ReactNode

function Step({
  stop,
  graph,
  links,
  onClose,
}: {
  readonly stop: FlowMapStop
  readonly graph: Manifest
  readonly links: Links
  readonly onClose: () => void
}) {
  const { step, title, notes } = stop
  const before = linksOf(graph, step, 'before')
  const after = linksOf(graph, step, 'after')
  const fields = fieldsOf(step.input)
  return (
    <>
      <header>
        <h2>{title}</h2>
        <button type="button" className="button button-line" onClick={onClose}>
          Overview
        </button>
      </header>
      <div>
        <p>{step.description ?? 'This step has no description.'}</p>
        <Fact term="Comes from">
          {before.length
            ? links(before)
            : step.path.length
              ? 'The child run starts'
              : 'The run starts'}
        </Fact>
        <Fact term="Leads to">{after.length ? links(after) : 'The end of the run'}</Fact>
        {notes.length > 0 && <Fact term="Rules">{notes.join('. ')}</Fact>}
        {step.waitsFor && step.waitsFor.length > 1 && (
          <Fact term="Events">
            {step.waitsFor.map((event) => (
              <code key={event}>{event}</code>
            ))}
          </Fact>
        )}
        {fields.length > 0 && (
          <Fact term="Form fields">
            {fields.map(([name, type]) => (
              <code key={name}>
                {name}: {type}
              </code>
            ))}
          </Fact>
        )}
      </div>
    </>
  )
}

function Overview({
  stops,
  links,
}: {
  readonly stops: readonly FlowMapStop[]
  readonly links: Links
}) {
  const pick = (belongs: (stop: FlowMapStop) => unknown, reason: (stop: FlowMapStop) => string) =>
    stops.filter(belongs).map((stop) => ({
      key: stopKey(stop.step.path, stop.step.id),
      id: stop.step.id,
      reason: reason(stop),
    }))
  const isRoot = ({ step }: FlowMapStop) => step.path.length === 0
  const none = () => ''
  const starts = pick((stop) => isRoot(stop) && stop.step.start, none)
  const ends = pick((stop) => isRoot(stop) && stop.step.completes, none)
  const waits = pick(
    ({ step }) => step.waitsFor || step.kind === 'view',
    ({ notes }) => notes[0]?.replace('Waits for ', '') ?? '',
  )
  const undo = pick(({ step }) => step.compensable, none)
  return (
    <>
      <header>
        <h2>Overview</h2>
      </header>
      <div>
        <p>Select a step to see what leads to it and what can follow.</p>
        <Fact term="Starts at">{links(starts)}</Fact>
        <Fact term={ends.length > 1 ? `Can end at ${ends.length} steps` : 'Ends at'}>
          {ends.length ? links(ends) : 'No fixed end'}
        </Fact>
        {waits.length > 0 && <Fact term={`Stops to wait at ${waits.length}`}>{links(waits)}</Fact>}
        {undo.length > 0 && <Fact term="Undone after a failure">{links(undo)}</Fact>}
      </div>
    </>
  )
}

function Fact({ term, children }: { readonly term: string; readonly children: ReactNode }) {
  return (
    <section>
      <h3>{term}</h3>
      {typeof children === 'string' ? <p>{children}</p> : children}
    </section>
  )
}
