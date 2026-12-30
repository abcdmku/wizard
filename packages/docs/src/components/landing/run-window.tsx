import { inspect } from '@openwizard/core/inspect'
import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import { RunActions } from '../map/demo'
import { FlowMap } from '../map/flow-map'
import { markSteps } from '../map/mark-step'
import { RunLog } from '../map/run-log'
import { stopKey } from '../map/run-stops'
import { StatusChip } from '../map/status'
import { type RunPhase, type StepTime, useFlowRun } from '../map/use-flow-run'
import { orderDemo } from './order-wizard'

/** The timeline shows at least this much, so the first bars do not start out full width. */
const MIN_SPAN_MS = 9000

export function captionFor({
  phase,
  wasStopped,
  refunded,
  action,
}: {
  phase: RunPhase
  wasStopped: boolean
  refunded?: boolean
  action?: string | undefined
}): string {
  if (phase === 'dead') return 'The process stopped. Resume the order from its last saved step.'
  if (phase === 'halted')
    return action
      ? `One step needs your approval to run again. Select ${action} to continue.`
      : 'One step needs your approval to run again.'
  if (phase === 'waiting')
    return 'Payment received. Approve the order to ship it, or skip 48 hours to see the refund.'
  if (phase === 'done' && refunded) return 'Approval timed out. The payment was refunded.'
  if (phase === 'done')
    return wasStopped
      ? 'The order shipped, and the card was charged once.'
      : 'The order shipped. Run it again and stop the process during the payment.'
  if (wasStopped)
    return 'The order resumed from saved progress. The bank recognizes the same payment.'
  return 'Stop the process during payment, then resume it to see how the order recovers.'
}

/** A real run beside its code. The reader can stop the process and resume from the snapshot. */
export function RunWindow({ children }: { readonly children: ReactNode }) {
  const flow = useFlowRun(orderDemo, 120)
  const { phase, stops, times, log, clock, outage, start } = flow
  const graph = useMemo(() => inspect(orderDemo.wizard), [])
  const frame = useRef<HTMLDivElement>(null)

  useEffect(() => {
    const delay = setTimeout(start, 900)
    return () => clearTimeout(delay)
  }, [start])

  useEffect(() => {
    const atWork = ['running', 'retrying', 'waiting', 'failed']
    const marks = [...(stops ?? [])].filter(([, { kind }]) => atWork.includes(kind))
    markSteps(frame.current, graph, new Map(marks.map(([key, { kind }]) => [key, kind])))
  }, [graph, stops])

  const span = Math.max(MIN_SPAN_MS, clock * 1.04)
  return (
    <section className="run-window" aria-label="A live order">
      <div className="frame" ref={frame}>
        <header className="run-bar">
          <code>order-1042</code>
          <StatusChip phase={phase} />
          <RunActions flow={flow} />
        </header>
        <p className="run-window-caption" aria-live="polite">
          {captionFor({
            phase,
            wasStopped: outage !== null,
            refunded: stops?.get(stopKey([], 'refund'))?.kind === 'done',
            action: flow.actions[0]?.label,
          })}
        </p>
        <div className="run-window-body">
          <div className="run-window-code">{children}</div>
          <div className="run-window-run">
            <div className="run-map timeline">
              <Axis span={span} />
              {outage && <Outage outage={outage} clock={clock} span={span} />}
              <FlowMap
                graph={graph}
                live={stops}
                row={40}
                brief
                note={(key) => (
                  <Bar
                    time={times?.get(key)}
                    kind={stops?.get(key)?.kind}
                    text={stops?.get(key)?.text ?? ''}
                    clock={clock}
                    span={span}
                  />
                )}
              />
            </div>
            <RunLog lines={log} />
          </div>
        </div>
      </div>
    </section>
  )
}

const TICKS = [2, 5, 10, 20, 30, 60]

/** Seconds since the run started, about four marks whatever the length of the run. */
function Axis({ span }: { readonly span: number }) {
  const every = (TICKS.find((tick) => span / 1000 / tick <= 5) ?? 120) * 1000
  const marks = Array.from({ length: Math.floor(span / every) + 1 }, (_, i) => i * every)
  return (
    <div className="axis" aria-hidden="true">
      {marks.map((mark) => (
        <span key={mark} style={{ left: percent(mark, span) }}>
          {mark / 1000}s
        </span>
      ))}
    </div>
  )
}

interface BarProps {
  readonly time: StepTime | undefined
  readonly kind: string | undefined
  readonly text: string
  readonly clock: number
  readonly span: number
}

const percent = (value: number, span: number) => `${Math.min(100, (100 * value) / span)}%`

/** When one step was at work. A step that still waits stays open to the right. */
function Bar({ time, kind, text, clock, span }: BarProps) {
  const isOpen = kind === 'waiting'
  const end = time?.to ?? (isOpen ? span : clock)
  return (
    <>
      <span className="bar-track">
        {time && kind !== 'skipped' && (
          <span
            className="bar"
            data-state={kind}
            style={{
              left: percent(time.from, span),
              width: percent(Math.max(end - time.from, span / 140), span),
            }}
          />
        )}
      </span>
      <span className="flow-note">{text}</span>
    </>
  )
}

/** The time without a process, drawn across every row. */
function Outage({
  outage,
  clock,
  span,
}: {
  readonly outage: StepTime
  readonly clock: number
  readonly span: number
}) {
  const end = outage.to ?? Math.max(clock, outage.from)
  return (
    <span className="outage" aria-hidden="true">
      <span
        style={{
          left: percent(outage.from, span),
          width: percent(Math.max(end - outage.from, span / 90), span),
        }}
      />
    </span>
  )
}
