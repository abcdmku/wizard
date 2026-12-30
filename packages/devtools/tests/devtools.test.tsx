/** The panel over a run and over a mirror: the answer, the reason behind it, and the way back. */
import { inspect } from '@openwizard/core/inspect'
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, describe, expect, it } from 'vitest'
import { Devtools, type DevtoolsFocus } from '../src'
import { context, makeMirror, makeRun, pipeline, runToWait, settle } from './fixture'

afterEach(() => {
  cleanup()
  localStorage.clear()
})

const open = { defaultView: { open: true } } as const
const answer = () => screen.getByRole('status').textContent
const row = (title: string) =>
  screen.getByRole('treeitem', { name: (name) => name === title || name.startsWith(`${title} `) })
const says = (title: string) => row(title).textContent?.trim()
const pane = (name: 'Map' | 'Step' | 'Events') => screen.getByRole('region', { name })
const step = () => pane('Step').textContent
const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Timeline' })
const event = (name: RegExp) => within(pane('Events')).getByRole('button', { name })
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))

describe('<Devtools source={run}>', () => {
  it('answers while closed, and opens with the button or the hotkey', async () => {
    const { run } = makeRun()
    render(<Devtools source={run} />)
    const closed = screen.getByRole('button', { name: 'Ready to start' })
    await runToWait(run)
    await waitFor(() => expect(closed.textContent).toBe('Waiting for payment.captured'))
    fireEvent.click(closed)
    expect(document.querySelector('.owd-mark')?.getAttribute('aria-hidden')).toBe('true')
    expect(answer()).toBe('Waiting for payment.captured')
    // The keyboard goes with the reader: into the panel, and back to the button.
    expect(document.activeElement).toBe(screen.getByRole('region', { name: 'Devtools' }))
    press('Close the devtools')
    expect(screen.queryByRole('status')).toBeNull()
    expect(document.activeElement?.textContent).toBe('Waiting for payment.captured')
    fireEvent.keyDown(document, { key: 'd', ctrlKey: true, shiftKey: true })
    expect(answer()).toBe('Waiting for payment.captured')
    run.dispose()
  })

  it('shows the step that holds the run, until the reader picks another', async () => {
    const { run } = makeRun()
    await runToWait(run)
    render(<Devtools source={run} {...open} />)
    expect(step()).toContain('Await payment')
    expect(step()).toContain('Send payment.captured to continue.')
    expect(row('Await payment').getAttribute('aria-selected')).toBe('false')

    fireEvent.click(row('Pack'))
    expect(step()).toContain('Not startedIt starts after Await payment.')
    fireEvent.click(row('Rejected'))
    expect(step()).toContain('SkippedGate chose another branch.')
    fireEvent.click(row('Ingest'))
    expect(within(pane('Step')).getByRole('region', { name: 'Output' }).textContent).toContain(
      '"rows": 100',
    )
    press('Show the current step')
    expect(step()).toContain('Send payment.captured to continue.')
    run.dispose()
  })

  it('goes from one step to the next through its links, and to the events of a step', async () => {
    const { run } = makeRun()
    await runToWait(run)
    render(<Devtools source={run} context={context} {...open} />)
    fireEvent.click(row('Gate'))
    fireEvent.click(within(pane('Step')).getByRole('button', { name: 'Enrich' }))
    expect(row('Enrich').getAttribute('aria-selected')).toBe('true')
    press('Show only the events of this step')
    const lines = within(screen.getByRole('list', { name: 'Events' })).getAllByRole('listitem')
    expect(lines.map((line) => line.querySelector('.owd-log-text')?.textContent)).toEqual([
      'enrich started',
      'enrich done',
    ])
    // The filter narrows the list and leaves the timeline alone.
    expect(Number(slider().max)).toBeGreaterThan(5)
    press('Show only the events of this step')
    expect(event(/gate started/)).toBeTruthy()
    run.dispose()
  })

  it('says what failed, how often it tried and when it tries again', async () => {
    const { run, sched } = makeRun(async () => {
      throw new Error('card declined')
    })
    await runToWait(run)
    render(<Devtools source={run} {...open} />)
    expect(answer()).toBe('Ingest failed, trying again')
    expect(step()).toContain('Trying againThe last attempt failed. The next one starts on its own.')
    expect(step()).toContain('Errorcard declined')
    expect(step()).toContain('Attempts1 of 3, next soon')
    for (let attempt = 0; attempt < 2; attempt++) {
      sched.advance(1_000)
      await settle()
    }
    await waitFor(() => expect(answer()).toBe('Ingest failed: card declined'))
    expect(step()).toContain('The run has halted here. Retry the step, or skip it to go on.')
    expect(step()).toContain('Attempts3 of 3')
    run.dispose()
  })

  it('replays the answer, the map and the step while the timeline moves', async () => {
    const { run } = makeRun()
    await runToWait(run)
    render(<Devtools source={run} context={context} {...open} />)
    await waitFor(() => expect(Number(slider().max)).toBeGreaterThan(5))
    expect(screen.getByRole<HTMLButtonElement>('button', { name: 'Live' }).disabled).toBe(true)
    fireEvent.change(slider(), { target: { value: '0' } })
    expect(answer()).toBe('Ready to start')
    expect(says('Ingest')).toBe('Ingest')

    // An event moves the timeline to it, and the panel shows the step it is about.
    fireEvent.click(event(/enrich started/))
    expect(answer()).toBe('Normalize and Enrich are running')
    expect(says('Enrich')).toBe('Enrich Running')
    expect(says('Await payment')).toBe('Await payment')
    expect(step()).toContain('Its run function has not returned yet.')
    expect(event(/enrich started/).getAttribute('aria-current')).toBe('true')
    // A picked step shows its past too.
    fireEvent.click(row('Gate'))
    expect(step()).toContain('Not startedIt needs Normalize and Enrich to finish first.')

    press('Back to live')
    expect(answer()).toBe('Waiting for payment.captured')
    run.dispose()
  })

  it('jumps to an event the timeline has no moment for, with bookkeeping shown', async () => {
    const { run } = makeRun()
    await runToWait(run)
    render(<Devtools source={run} context={context} {...open} />)
    fireEvent.change(screen.getByRole('combobox', { name: 'Kind' }), { target: { value: 'raw' } })
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find an event' }), {
      target: { value: 'attempt 1' },
    })
    fireEvent.click(event(/ingest attempt 1 started/))
    expect(slider().getAttribute('aria-valuetext')).toBe('ingest started')
    run.dispose()
  })

  it('keeps recording while it is closed, child runs included', async () => {
    const { run } = makeRun()
    render(<Devtools source={run} />)
    await runToWait(run)
    await run.send('payment.captured', { paymentId: 'p1' })
    await settle()
    await settle()
    fireEvent.click(await screen.findByRole('button', { name: 'Waiting for the Review form' }))
    fireEvent.change(screen.getByRole('searchbox', { name: 'Find an event' }), {
      target: { value: 'count' },
    })
    fireEvent.click(event(/count started/))
    expect(answer()).toBe('Count is running')
    expect(step()).toContain('Count')
    expect(says('Packed')).toBe('Packed')
    run.dispose()
  })

  it('gives the buttons of the app the step on show and the state of the run', async () => {
    const { run } = makeRun()
    await runToWait(run)
    const seen: DevtoolsFocus[] = []
    const actions = (focus: DevtoolsFocus) => {
      seen.push(focus)
      return <button type="button">Retry {focus.step?.id}</button>
    }
    render(<Devtools source={run} context={context} {...open} actions={actions} />)
    expect(screen.getByRole('button', { name: 'Retry awaitPayment' })).toBeTruthy()
    expect(seen.at(-1)).toMatchObject({ status: 'waiting', isPast: false })
    fireEvent.click(row('Count'))
    expect(seen.at(-1)?.step).toEqual({ id: 'count', path: ['pack'], key: 'pack/count' })
    fireEvent.change(slider(), { target: { value: '0' } })
    expect(seen.at(-1)).toMatchObject({ status: 'idle', isPast: true })
    run.dispose()
  })
})

describe('<Devtools source={mirror} graph={inspect(wizard)}>', () => {
  it('shows the projected state and says what only a run can show', async () => {
    const { run, mirror } = makeMirror()
    render(<Devtools source={mirror} graph={inspect(pipeline)} {...open} />)
    await runToWait(run)
    await waitFor(() => expect(answer()).toBe('Waiting for payment.captured'))
    expect(says('Gate')).toBe('Gate Done')
    fireEvent.click(row('Ingest'))
    expect(step()).toContain('"rows": 100')
    // Read from the projected state, because a mirror has no explain().
    fireEvent.click(row('Pack'))
    expect(step()).toContain('It starts after Await payment.')
    fireEvent.click(row('Count'))
    expect(step()).toContain('The mirror does not show what happens inside Pack.')
    expect(screen.queryByRole('slider')).toBeNull()
    expect(pane('Events').textContent).toContain('A mirror has no events and no timeline.')
    mirror.dispose()
    run.dispose()
  })
})
