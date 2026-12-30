/** The event list: sentences for what a reader would notice, live, filtered and selectable. */
import type { RunEvent } from '@openwizard/core'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type EventFilter, EventLog } from '../src'
import { makeRun, runToWait } from './fixture'

afterEach(cleanup)

const rows = () => [...document.querySelectorAll<HTMLElement>('[data-row]')]
const sentences = () => rows().map((row) => row.querySelector('.owd-log-text')?.textContent)
const find = (text: string) =>
  fireEvent.change(screen.getByRole('searchbox', { name: 'Find an event' }), {
    target: { value: text },
  })
const choose = (name: 'Step' | 'Kind', value: string) =>
  fireEvent.change(screen.getByRole('combobox', { name }), { target: { value } })

describe('<EventLog source={run}>', () => {
  it('tells the story so far, then follows the run, one line per thing that happened', async () => {
    const { run } = makeRun()
    await run.start()
    render(<EventLog source={run} />)
    await waitFor(() => expect(sentences()).toEqual(['Run started at form', 'form started']))
    await runToWait(run)
    await waitFor(() => expect(sentences()).toContain('ingest done'))
    expect(sentences()).toContain('gate done, next is awaitPayment')
    // The first attempt, its success and the cursor move add nothing to `started` and `done`.
    expect(sentences().join('\n')).not.toMatch(/attempt 1|->|moved/)
    run.dispose()
  })

  it('says which child run an event belongs to', async () => {
    const { run } = makeRun()
    render(<EventLog source={run} filter={{ text: 'count' }} />)
    await runToWait(run)
    await run.send('payment.captured', { paymentId: 'p1' })
    await waitFor(() => expect(sentences()).toContain('count done'))
    const row = rows().find((candidate) => candidate.textContent?.includes('count done'))
    expect(row?.textContent).toContain('in pack')
    run.dispose()
  })

  it('tells one failure once', async () => {
    const { run } = makeRun(async () => {
      throw new Error('offline')
    })
    await runToWait(run)
    render(<EventLog source={run} />)
    await waitFor(() =>
      expect(sentences().filter((text) => text?.includes('offline'))).toEqual([
        'ingest attempt 1 failed: offline, will retry',
      ]),
    )
    run.dispose()
  })
})

describe('<EventLog events={…}>', () => {
  it('finds events by sentence or type and hands back the pressed one', async () => {
    const { run } = makeRun()
    await runToWait(run)
    const picked: RunEvent[] = []
    render(<EventLog events={run.log()} onSelect={(event) => picked.push(event)} />)
    find('step.done')
    expect(sentences()).toEqual([
      'ingest done',
      'normalize done',
      'enrich done',
      'gate done, next is awaitPayment',
    ])
    find('gate')
    fireEvent.click(screen.getByRole('button', { name: /gate done/ }))
    expect(picked[0]).toMatchObject({ type: 'step.done', step: 'gate' })
    find('nothing like this')
    expect(screen.getByText('No event matches.')).toBeTruthy()
    run.dispose()
  })

  it('narrows the list by step and by kind, and tells the app', async () => {
    const { run } = makeRun(async () => {
      throw new Error('offline')
    })
    await runToWait(run)
    const seen: EventFilter[] = []
    render(<EventLog events={run.log()} onFilterChange={(filter) => seen.push(filter)} />)
    choose('Step', 'form')
    expect(sentences()).toEqual(['form started', 'form input changed'])
    choose('Kind', 'data')
    expect(sentences()).toEqual(['form input changed'])
    choose('Step', '')
    choose('Kind', 'failures')
    expect(sentences()).toEqual(['ingest attempt 1 failed: offline, will retry'])
    choose('Kind', 'events')
    expect(sentences()?.[0]).toBe('ingest retry (attempt 2) at 1100ms')
    expect(seen).toEqual([
      { step: 'form' },
      { step: 'form', kind: 'data' },
      { kind: 'data' },
      { kind: 'failures' },
      { kind: 'events' },
    ])
    run.dispose()
  })

  it('counts the events inside a child wizard as events of its step', async () => {
    const { run } = makeRun()
    render(<EventLog source={run} filter={{ step: 'pack' }} />)
    await runToWait(run)
    await run.send('payment.captured', { paymentId: 'p1' })
    await waitFor(() => expect(sentences()).toContain('count done'))
    expect(sentences()).toContain('pack started')
    expect(sentences()).not.toContain('review started')
    run.dispose()
  })

  it('copies one line, or every event on show', async () => {
    const { run } = makeRun()
    await runToWait(run)
    const copied: string[] = []
    vi.stubGlobal('navigator', {
      clipboard: { writeText: async (text: string) => void copied.push(text) },
    })
    render(<EventLog events={run.log()} filter={{ text: 'gate' }} />)
    fireEvent.click(screen.getByRole('button', { name: 'Copy these events' }))
    await waitFor(() => expect(screen.getByRole('button', { name: 'Copied' })).toBeTruthy())
    expect(copied).toEqual(['+0 ms     gate started\n+0 ms     gate done, next is awaitPayment'])
    fireEvent.click(screen.getAllByRole('button', { name: 'Copy this line' })[0] ?? document.body)
    await waitFor(() => expect(copied.at(-1)).toBe('+0 ms     gate started'))
    // Without a clipboard the button says so.
    vi.stubGlobal('navigator', {})
    fireEvent.click(screen.getAllByRole('button', { name: 'Copy this line' })[0] ?? document.body)
    expect(
      await screen.findByRole('button', { name: 'The browser did not allow copying' }),
    ).toBeTruthy()
    vi.unstubAllGlobals()
    run.dispose()
  })

  it('moves through the rows with the arrow keys', async () => {
    const { run } = makeRun()
    await runToWait(run)
    render(<EventLog events={run.log()} />)
    rows()[0]?.focus()
    fireEvent.keyDown(rows()[0] ?? document.body, { key: 'ArrowDown' })
    expect(document.activeElement).toBe(rows()[1])
    fireEvent.keyDown(rows()[1] ?? document.body, { key: 'ArrowUp' })
    expect(document.activeElement).toBe(rows()[0])
    run.dispose()
  })

  it('shows the bookkeeping on request, but only the rows in view', async () => {
    const { run } = makeRun()
    await runToWait(run)
    render(<EventLog events={run.log()} filter={{ kind: 'raw' }} />)
    expect(sentences()).toContain('form arrived')
    expect(rows().length).toBeLessThan(run.log().length)
    const box = document.querySelector('.owd-scroll')
    if (box === null) throw new Error('no box')
    fireEvent.scroll(box, { target: { scrollTop: run.log().length * 26 } })
    expect(sentences()).toContain('awaitPayment started')
    run.dispose()
  })

  it('says when nothing has happened', () => {
    render(<EventLog events={[]} />)
    expect(screen.getByText('Events appear here as the run moves.')).toBeTruthy()
  })
})
