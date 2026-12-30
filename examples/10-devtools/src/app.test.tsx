/** Drive the page the way a person does, and see the panel tell the same story. */
import { createTestScheduler } from '@openwizard/core/testing'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { App } from './App'
import { createOrderRun, makeOrderDeps } from './order'
import { pipeline } from './pipeline'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const button = (name: string | RegExp) => screen.getByRole('button', { name })
const press = (name: string | RegExp) => fireEvent.click(button(name))
const answer = () => screen.getByRole('status').textContent
const answers = (text: string | RegExp) =>
  waitFor(() => expect(answer()).toMatch(text), { timeout: 8_000 })
const panel = () => screen.getByRole('region', { name: 'Devtools' })

describe('10 devtools: the page drives a run and the panel follows', () => {
  it('halts inside the child wizard, recovers from the panel, and goes back in time', async () => {
    render(<App />)
    expect(answer()).toBe('Ready to start')
    fireEvent.click(screen.getByLabelText('Take the label printer offline'))
    press('Start the run')
    await answers('Charge failed, trying again')
    await answers('Waiting for order.reviewed')
    press('Approve the order')
    await answers('Label failed: the label printer is offline')
    fireEvent.click(screen.getByLabelText('Take the label printer offline'))
    // The app added this button to the header of the panel.
    fireEvent.click(within(panel()).getByRole('button', { name: 'Retry' }))
    await answers(/^Done in /)

    press(/^\+\S+ \S+ route done, next is review/)
    expect(answer()).toBe('Review is next')
    press('Back to live')
    expect(answer()).toMatch(/^Done in /)
  }, 30_000)

  it('writes the code for the options, and the panel uses them', async () => {
    render(<App first="batch" />)
    fireEvent.change(screen.getByLabelText('Position'), { target: { value: 'right' } })
    fireEvent.click(screen.getByLabelText('Add a Retry button'))
    fireEvent.click(screen.getByLabelText('Hide the card and the mail address'))
    expect(panel().dataset.position).toBe('right')
    expect(within(panel()).queryByRole('button', { name: 'Retry' })).toBeNull()
    expect(document.querySelector('.playground code')?.textContent).toBe(
      [
        '<Devtools',
        '  source={run}',
        '  context={context}',
        "  view={{ position: 'right' }}",
        '  redact={hidePersonal}',
        '/>',
      ].join('\n'),
    )
  })
})

describe('the flows', () => {
  it('refunds a large order that nobody reviews in time', async () => {
    const scheduler = createTestScheduler({ now: 0 })
    const run = createOrderRun(makeOrderDeps(0), scheduler)
    await run.start()
    await waitFor(() => {
      scheduler.advance(1_000)
      expect(run.getState().steps.review.status).toBe('active')
    })
    scheduler.advance(300_000)
    await run.whenIdle()
    expect(run.getState().steps.refund.output).toEqual({ refunded: 820 })
    expect(run.getState().steps.pack.status).toBe('skipped')
    run.dispose()
  })

  it('quarantines the batch when approval times out', async () => {
    const scheduler = createTestScheduler({ now: 0 })
    const run = pipeline.create(
      { source: 'crm-export' },
      {
        scheduler,
        deps: {
          source: { fetch: () => ({ rows: 100 }) },
          normalizer: { run: async (rows) => ({ normalized: rows }) },
          enricher: { run: async (rows) => ({ enriched: rows, quality: 0.9 }) },
          warehouse: { write: () => ({ batchId: 'b-1' }) },
        },
      },
    )
    try {
      await run.start()
      await waitFor(() => expect(run.getState().steps.approve.status).toBe('active'))
      scheduler.advance(120_000)
      await run.whenIdle()
      expect(run.getState().status).toBe('done')
      expect(run.getState().output).toBe('quarantined (quality 0.9)')
      expect(run.getState().steps.quarantine.status).toBe('done')
      expect(run.getState().steps.approve).toMatchObject({
        status: 'skipped',
        skipReason: 'timeout',
      })
      expect(run.getState().steps.persist.status).toBe('skipped')
    } finally {
      run.dispose()
    }
  })
})
