import { inspect } from '@openwizard/core/inspect'
import { type ReactNode, useEffect, useMemo, useRef, useState } from 'react'
import { type DemoName, demoFor } from './demos'
import type { FlowDemo } from './flow-demo'
import { FlowMap } from './flow-map'
import { markSteps } from './mark-step'
import { RunLog } from './run-log'
import { stopKey } from './run-stops'
import { StatusChip } from './status'
import { useFlowRun } from './use-flow-run'

type FlowRun = ReturnType<typeof useFlowRun>

/** The buttons that make sense at this point of the run. */
export function RunActions({ flow }: { readonly flow: FlowRun }) {
  const { phase, actions, start, kill, resume } = flow
  const isLive = phase === 'running' || phase === 'waiting'
  const isOver = phase === 'done' || phase === 'failed'
  return (
    <div className="run-actions">
      {isLive && (
        <button type="button" className="button button-line" onClick={kill}>
          Stop process
        </button>
      )}
      {actions.map((action, index) => (
        <button
          key={action.label}
          type="button"
          className={index ? 'button button-line' : 'button'}
          onClick={action.run}
        >
          {action.label}
        </button>
      ))}
      {phase === 'dead' && (
        <button type="button" className="button" onClick={resume}>
          Resume
        </button>
      )}
      {phase === 'idle' && (
        <button type="button" className="button" onClick={start}>
          Run
        </button>
      )}
      {isOver && (
        <button type="button" className="button button-line" onClick={start}>
          Run again
        </button>
      )}
    </div>
  )
}

/** Code and a live run of it in one frame. Selecting a step marks its lines. */
export function Example({
  demo,
  hasLog = false,
  children,
}: {
  readonly demo: FlowDemo
  /** Lists the events of the run below its steps. */
  readonly hasLog?: boolean
  readonly children?: ReactNode
}) {
  const flow = useFlowRun(demo)
  const { phase, stops, result, log } = flow
  const failure = [...(stops?.values() ?? [])].find(({ kind }) => kind === 'failed')?.text
  const isOver = phase === 'failed' || phase === 'halted'
  const graph = useMemo(() => inspect(demo.wizard), [demo])
  const [selected, setSelected] = useState<string | null>(null)
  const frame = useRef<HTMLDivElement>(null)
  useEffect(() => {
    markSteps(frame.current, graph, new Map(selected === null ? [] : [[selected, 'selected']]))
  }, [graph, selected])
  return (
    <div className="frame example" ref={frame}>
      {children}
      <section aria-label="Live run">
        <div className="run-bar">
          <StatusChip phase={phase} />
          {phase === 'idle' && <span className="run-hint">Runs in your browser</span>}
          <RunActions flow={flow} />
        </div>
        <div className="run-map">
          <FlowMap
            graph={graph}
            live={stops}
            row={36}
            brief
            selected={selected}
            onSelect={({ step }) => {
              const key = stopKey(step.path, step.id)
              setSelected(selected === key ? null : key)
            }}
          />
        </div>
        {hasLog && <RunLog lines={log} />}
        {/* Always here, so the article below does not move when the run ends. */}
        <div className="run-result" data-failed={isOver ? '' : undefined} aria-live="polite">
          {isOver ? 'Error' : 'Output'}
          {phase === 'idle' ? (
            <span>Not run yet</span>
          ) : (
            <code title={result ?? failure}>{isOver ? failure : result}</code>
          )}
        </div>
      </section>
    </div>
  )
}

/** A live example inside an article, below the code passed as its children. */
export function Demo({
  name,
  children,
}: {
  readonly name: DemoName
  readonly children?: ReactNode
}) {
  const demo = demoFor(name)
  if (!demo) throw new Error(`Unknown demo ${name}`)
  return <Example demo={demo}>{children}</Example>
}
