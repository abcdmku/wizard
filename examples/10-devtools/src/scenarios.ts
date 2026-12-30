/** The flows a reader can try, each with the buttons that make sense at every point of its run. */
import type { RunSource } from '@openwizard/devtools'
import { createOrderRun, makeOrderDeps, type OrderDeps, orderContext } from './order'
import { type Deps, makeDeps } from './pipeline'
import { context, createPipelineRun, faults } from './wizard'

export interface Move {
  readonly label: string
  readonly press: () => Promise<unknown>
}

/** A run with its types left behind, so one page can drive any of them. */
export interface Demo {
  readonly run: RunSource
  readonly context: unknown
  readonly start: () => Promise<unknown>
  readonly reset: () => Promise<unknown>
  /** What a person can do while the run waits or has halted. */
  readonly moves: () => readonly Move[]
  /** Retries the step that halted the run, wherever it is. */
  readonly retry: () => Promise<unknown>
  readonly dispose: () => void
}

export interface Scenario {
  readonly title: string
  readonly about: string
  /** What the switch on the page breaks. */
  readonly fault: string
  readonly create: () => Demo
  readonly setBroken: (isBroken: boolean) => void
}

const orderFaults = { isPrinterDown: false }

function batchDemo(deps: Deps): Demo {
  const run = createPipelineRun(deps)
  const retry = () => run.retry('enrich')
  return {
    run,
    context,
    start: () => run.start(),
    reset: () => run.reset(),
    retry,
    dispose: () => run.dispose(),
    moves: () => {
      const { status } = run.getState()
      if (status === 'halted') return [{ label: 'Retry the step', press: retry }]
      if (status !== 'waiting') return []
      return [
        {
          label: 'Approve the batch',
          press: () => run.send('review.approved', { by: 'ada' }),
        },
      ]
    },
  }
}

function orderDemo(deps: OrderDeps): Demo {
  const run = createOrderRun(deps)
  // The printer fails inside the child, so the child is the run to retry.
  const retry = () =>
    run.getState().steps.pack.child?.status === 'halted'
      ? run.child('pack').retry('label')
      : run.retry('charge')
  return {
    run,
    context: orderContext,
    start: () => run.start(),
    reset: () => run.reset(),
    retry,
    dispose: () => run.dispose(),
    moves: () => {
      const { status, steps } = run.getState()
      if (status === 'halted' || steps.pack.child?.status === 'halted')
        return [{ label: 'Retry the step', press: retry }]
      if (steps.review.status !== 'active') return []
      return [
        { label: 'Approve the order', press: () => run.send('order.reviewed', { by: 'grace' }) },
      ]
    },
  }
}

export const scenarios = {
  order: {
    title: 'Fulfil an order',
    about:
      'Work side by side, retries, a branch, a wait with a deadline and a child wizard. The order is large, so it waits for your approval.',
    fault: 'Take the label printer offline',
    create: () => orderDemo(makeOrderDeps(1, orderFaults)),
    setBroken: (isBroken: boolean) => {
      orderFaults.isPrinterDown = isBroken
    },
  },
  batch: {
    title: 'Load a batch',
    about:
      'Fetches 100 rows, then normalizes and enriches them side by side. A reviewer has two minutes to approve the batch.',
    fault: 'Break the enrichment service',
    create: () => batchDemo(makeDeps(900, faults)),
    setBroken: (isBroken: boolean) => {
      faults.isEnrichmentDown = isBroken
    },
  },
} as const satisfies Record<string, Scenario>

export type ScenarioName = keyof typeof scenarios
