/** The map: every step in reading order, what a run is doing at each one, and the selection. */
import { defineWizard } from '@openwizard/core'
import { inspect } from '@openwizard/core/inspect'
import { createTestScheduler } from '@openwizard/core/testing'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { z } from 'zod'
import { type GraphSelection, overlayOf, WizardGraph } from '../src'
import { makeRun, pipeline, runToWait, settle } from './fixture'

afterEach(cleanup)

const graph = inspect(pipeline)
const stops = () =>
  within(screen.getByRole('tree', { name: 'Steps of ingest' })).getAllByRole('treeitem')
const stop = (name: RegExp) => screen.getByRole('treeitem', { name })
const says = (name: RegExp) => stop(name).textContent?.trim()
/** Path data of the lines a run has taken. */
const travelled = (root: HTMLElement) => root.querySelectorAll('.owd-rail-travelled').length

describe('without a run', () => {
  it('lists every step with its facts, child steps after the step that runs them', () => {
    render(<WizardGraph wizard={pipeline} />)
    expect(stops()).toHaveLength(graph.nodes.length)
    const names = stops().map((row) => row.querySelector('strong')?.textContent)
    expect(names.slice(names.indexOf('Pack'), names.indexOf('Pack') + 3)).toEqual([
      'Pack',
      'Count',
      'Packed',
    ])
    expect(stop(/^Await payment/).textContent).toContain(
      'Waits for payment.captured, times out after 15m',
    )
    expect(stop(/^Ingest/).textContent).toContain('Retries 2 times')
  })

  it('says how many warnings the wizard has and what they are', () => {
    render(<WizardGraph graph={graph} />)
    expect(screen.getByText(`${graph.warnings.length} warnings about this wizard`)).toBeTruthy()
    expect(screen.getByText(graph.warnings[0]?.message ?? '')).toBeTruthy()
  })

  it('asks for a wizard when it has none', () => {
    const { container } = render(<WizardGraph />)
    expect(container.textContent).toContain('Pass wizard, or graph from inspect(wizard)')
  })
})

describe('over a run', () => {
  it('says what each step is doing and follows a change', async () => {
    const { run } = makeRun()
    await run.start()
    const at = () => {
      const { statuses, current, childPaths } = overlayOf(run, run.getSnapshot())
      return (
        <WizardGraph
          graph={graph}
          statuses={statuses}
          activeStep={current}
          childPaths={childPaths}
        />
      )
    }
    const { container, rerender } = render(at())
    expect(says(/^Form/)).toBe('Form Waiting for input')
    expect(stop(/^Form/).getAttribute('aria-current')).toBe('step')
    expect(says(/^Ingest/)).toBe('Ingest')
    expect(travelled(container)).toBe(0)

    await runToWait(run)
    rerender(at())
    expect(says(/^Form/)).toBe('Form Done')
    expect(says(/^Await payment/)).toBe('Await payment Waiting for payment.captured')
    expect(says(/^Rejected/)).toBe('Rejected Skipped')

    await run.send('payment.captured', { paymentId: 'p1' })
    await settle()
    await settle()
    rerender(at())
    expect(says(/^Count/)).toBe('Count Done')
    run.dispose()
  })

  it('takes the line of a timeout, and not the branch a router passed over', async () => {
    const wizard = defineWizard(
      {
        name: 'deadline',
        context: z.object({}),
        events: { approved: z.object({}) },
      },
      ({ step, steps }) => {
        const gate = step({ next: () => 'wait' as const, targets: ['wait', 'expired'] })
        const wait = step({
          waitFor: { approved: () => ({ done: true }) },
          timeout: { after: '1m', next: 'expired' },
        })
        return steps({ gate, wait, expired: step({ run: () => 'late' }) }, { start: 'gate' })
      },
    )
    const scheduler = createTestScheduler({ now: 0 })
    const run = wizard.create({}, { scheduler })
    await run.start()
    scheduler.advance(60_000)
    await run.whenIdle()
    const { container } = render(
      <WizardGraph wizard={wizard} statuses={overlayOf(run, run.getSnapshot()).statuses} />,
    )
    expect(says(/^Wait/)).toBe('Wait Timed out')
    expect(says(/^Expired/)).toBe('Expired Done')
    // wait to expired. The line from gate to expired was offered but not taken.
    expect(travelled(container)).toBe(1)
    run.dispose()
  })
})

it('reports the pressed step with its path, and null when it is pressed again', () => {
  const seen: (GraphSelection | null)[] = []
  render(<WizardGraph graph={graph} onSelect={(selection) => seen.push(selection)} />)
  fireEvent.click(stop(/^Count/))
  expect(seen.at(-1)).toEqual({ id: 'count', path: ['pack'], key: 'pack/count' })
  expect(stop(/^Count/).getAttribute('aria-selected')).toBe('true')
  fireEvent.click(stop(/^Gate/))
  expect(seen.at(-1)).toEqual({ id: 'gate', path: [], key: 'gate' })
  expect(stop(/^Count/).getAttribute('aria-selected')).toBe('false')
  fireEvent.click(stop(/^Gate/))
  expect(seen.at(-1)).toBeNull()
})
