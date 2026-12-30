/** The timeline: drag to an earlier moment, see the run as it was, replay it, return to live. */
import { replay } from '@openwizard/core'
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { collectStatuses, type SnapshotLike, Timeline } from '../src'
import { context, makeRun, pipeline, runToWait, settle } from './fixture'
import { mappedParent } from './mapped-fixture'

afterEach(() => {
  cleanup()
  vi.useRealTimers()
})

const slider = () => screen.getByRole<HTMLInputElement>('slider', { name: 'Timeline' })
const at = () => slider().getAttribute('aria-valuetext')
const drag = (to: number) => fireEvent.change(slider(), { target: { value: String(to) } })
const dragTo = (text: string) => {
  for (let index = 0; index <= Number(slider().max); index++) {
    drag(index)
    if (at() === text) return
  }
  throw new Error(`no moment '${text}'`)
}
/** The colours along the line. */
const tones = () =>
  [...document.querySelectorAll<HTMLElement>('.owd-segments span')].map(
    (block) => block.dataset.tone,
  )

describe('<Timeline>', () => {
  it('shows the run as it was, the same state that replay computes', async () => {
    const { run } = makeRun()
    const seen: { snapshot: SnapshotLike | null; seq: number }[] = []
    render(<Timeline source={run} onScrub={(snapshot, seq) => seen.push({ snapshot, seq })} />)
    expect(slider().disabled).toBe(true)
    await runToWait(run)
    await waitFor(() => expect(at()).toBe('awaitPayment started'))
    expect(seen.at(-1)?.snapshot).toBeNull()

    dragTo('normalize started')
    const last = seen.at(-1)
    expect(last?.snapshot?.state).toEqual(
      replay(pipeline, run.log(), { context, instanceId: run.id, upTo: last?.seq ?? 0 }),
    )
    expect(last?.snapshot?.state.steps.normalize?.status).toBe('active')
    expect(last?.snapshot?.state.steps.gate?.status).toBe('idle')

    drag(0)
    expect(at()).toBe('Before the run started')
    expect(seen.at(-1)?.snapshot?.state.status).toBe('idle')
    fireEvent.click(screen.getByRole('button', { name: 'Back to live' }))
    expect(seen.at(-1)?.snapshot).toBeNull()
    expect(screen.queryByRole('button', { name: 'Back to live' })).toBeNull()
    run.dispose()
  })

  it('rebuilds child runs, and mapped ones by item', async () => {
    const { run } = makeRun()
    let past: SnapshotLike | null = null
    const { unmount } = render(<Timeline source={run} onScrub={(snapshot) => (past = snapshot)} />)
    await runToWait(run)
    await run.send('payment.captured', { paymentId: 'p1' })
    await waitFor(() => expect(at()).toBe('review started'))
    dragTo('count done')
    const inPack = collectStatuses(past as unknown as SnapshotLike).statuses
    expect(inPack['pack/count']).toMatchObject({ status: 'done' })
    expect(inPack['pack/packed']).toEqual({ status: 'idle' })
    expect(inPack.pack).toMatchObject({ status: 'active' })
    unmount()
    run.dispose()

    const mapped = mappedParent.create({ names: ['ada', 'grace'] })
    render(<Timeline source={mapped} onScrub={(snapshot) => (past = snapshot)} />)
    await mapped.start()
    await mapped.whenIdle()
    await mapped.child('batch', 1).child('0').setInput('form', { confirmed: true })
    await waitFor(() => expect(at()).toBe('form input changed'))
    drag(Number(slider().max) - 1)
    expect(collectStatuses(past as unknown as SnapshotLike).statuses).toMatchObject({
      'batch/0/0/form': { status: 'active' },
      'batch/1/0/form': { status: 'active' },
    })
    mapped.dispose()
  })

  it('reads several edits of a form as one moment that ends with the last of them', async () => {
    const { run } = makeRun()
    let past: SnapshotLike | null = null
    render(<Timeline source={run} onScrub={(snapshot) => (past = snapshot)} />)
    await run.start()
    for (const name of ['a', 'ad', 'ada']) await run.setInput('form', { name })
    await run.next()
    await settle()
    await waitFor(() => expect(Number(slider().max)).toBeGreaterThan(3))
    dragTo('form input changed')
    // The submit that follows belongs to the next moment, so the form is still open.
    expect((past as unknown as SnapshotLike).state.steps.form).toMatchObject({
      status: 'active',
      input: { name: 'ada' },
    })
    drag(Number(slider().value) - 1)
    expect(at()).toBe('form started')
    run.dispose()
  })

  it('is painted in what the run was doing, from the first event if it knows the context', async () => {
    const { run } = makeRun()
    await runToWait(run)
    const late = render(<Timeline source={run} />)
    expect(at()).toBe('Where the panel started watching')
    expect(late.container.textContent).toContain('Pass context to see it from the first event.')
    late.unmount()

    render(<Timeline source={run} context={context} />)
    await waitFor(() => expect(tones().length).toBeGreaterThan(5))
    expect(tones().slice(0, 3)).toEqual(['idle', 'running', 'waiting'])
    expect(tones().at(-1)).toBe('waiting')
    // Steps follow each other without a pause here, so nothing waits in between.
    expect(
      tones()
        .slice(4, -1)
        .every((tone) => tone === 'running'),
    ).toBe(true)
    run.dispose()
  })

  it('marks a failed attempt, and stays there until the retry starts', async () => {
    const { run, sched } = makeRun(async () => {
      throw new Error('offline')
    })
    let past: SnapshotLike | null = null
    render(<Timeline source={run} onScrub={(snapshot) => (past = snapshot)} />)
    await runToWait(run)
    await waitFor(() => expect(tones().at(-1)).toBe('failed'))
    sched.advance(100)
    await settle()
    await waitFor(() => expect(at()).toBe('ingest attempt 2 failed: offline, will retry'))
    dragTo('ingest attempt 1 failed: offline, will retry')
    expect(collectStatuses(past as unknown as SnapshotLike).statuses.ingest?.phase).toBe('retrying')
    run.dispose()
  })

  it('drops the oldest moments of a long run and still shows the rest as they were', async () => {
    const { run } = makeRun()
    let past: SnapshotLike | null = null
    render(<Timeline source={run} maxEvents={60} onScrub={(snapshot) => (past = snapshot)} />)
    await runToWait(run)
    await run.send('payment.captured', { paymentId: 'p1' })
    await waitFor(() => expect(at()).toBe('review started'))
    drag(0)
    expect(at()).toBe('Where the panel started watching')
    expect(Number(slider().max)).toBeLessThan(15)
    dragTo('pack done')
    expect(collectStatuses(past as unknown as SnapshotLike).statuses).toMatchObject({
      pack: { status: 'done' },
      'pack/packed': { status: 'done' },
      review: { status: 'idle' },
    })
    run.dispose()
  })

  it('plays from the start to the present and can be paused', async () => {
    const { run } = makeRun()
    render(<Timeline source={run} />)
    await runToWait(run)
    await waitFor(() => expect(at()).toBe('awaitPayment started'))
    vi.useFakeTimers()
    fireEvent.click(screen.getByRole('button', { name: 'Replay' }))
    expect(at()).toBe('Before the run started')
    act(() => vi.advanceTimersToNextTimer())
    expect(at()).toBe('run started at form')
    fireEvent.click(screen.getByRole('button', { name: 'Pause' }))
    act(() => vi.advanceTimersByTime(20_000))
    expect(at()).toBe('run started at form')
    fireEvent.click(screen.getByRole('button', { name: 'Play' }))
    for (let index = 0; index < 40; index++) act(() => vi.advanceTimersByTime(500))
    expect(at()).toBe('awaitPayment started')
    expect(screen.getByRole('button', { name: 'Replay' })).toBeTruthy()
    run.dispose()
  })
})
