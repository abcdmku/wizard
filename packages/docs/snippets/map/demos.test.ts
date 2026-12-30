import { readFileSync } from 'node:fs'
import type { AnyWizardDefinition, Run } from '@openwizard/core'
import { inspect } from '@openwizard/core/inspect'
import { createTestScheduler } from '@openwizard/core/testing'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { captionFor } from '../../src/components/landing/run-window'
import { demoFor, demoNames } from '../../src/components/map/demos'
import { actionsFor } from '../../src/components/map/flow-demo'
import { readStops, stopKey } from '../../src/components/map/run-stops'
import { findStepSources } from '../../src/components/map/step-source'

/** Presses the first button on offer until the run ends, the way a reader would. */
async function playThrough(name: string, choose = 0) {
  const demo = demoFor(name)
  if (!demo) throw new Error(name)
  const scheduler = createTestScheduler({ now: 0 })
  const deps = demo.deps?.()
  const run: Run<AnyWizardDefinition> = Reflect.apply(demo.wizard.create, demo.wizard, [
    demo.context,
    { scheduler, ...(deps ? { deps } : {}) },
  ])
  await run.start()
  for (let turn = 0; turn < 40; turn++) {
    const { status } = run.getState()
    if (status === 'done' || status === 'failed' || status === 'halted') break
    const actions = actionsFor(run, demo, scheduler.now(), scheduler.advance)
    ;(actions[choose] ?? actions[0])?.run()
    await vi.advanceTimersByTimeAsync(6000)
    if (run.waitingFor().length === 0) scheduler.advance(2000)
  }
  return run
}

describe('live examples', () => {
  const failing = new Set(['undo', 'trip'])
  beforeEach(() => vi.useFakeTimers())
  afterEach(() => vi.useRealTimers())

  it('points to the interrupted step after a restart and distinguishes a refund from shipping', () => {
    expect(captionFor({ phase: 'halted', wasStopped: true, action: 'Retry reserve' })).toContain(
      'Retry reserve',
    )
    expect(captionFor({ phase: 'done', wasStopped: true, refunded: true })).toContain('refunded')
    expect(captionFor({ phase: 'done', wasStopped: true })).toContain('charged once')
  })

  it.each(demoNames)('%s runs to its end', async (name) => {
    const run = await playThrough(name)
    expect(run.getState().status).toBe(failing.has(name) ? 'failed' : 'done')
    run.dispose()
  })

  it('shows every booking undone after the card is declined', async () => {
    const run = await playThrough('trip')
    const stops = readStops(run)
    const text = (id: string) => stops.get(stopKey([], id))?.text
    expect(['reserveFlight', 'reserveHotel', 'reserveCar'].map(text)).toEqual([
      'Undone',
      'Undone',
      'Undone',
    ])
    expect(text('charge')).toBe('Card declined')
  })

  it('takes the timeout branch when the reader skips the deadline', async () => {
    const run = await playThrough('learn/wait', 1)
    expect(run.getState().output).toBe('Expired after 48 hours')
    expect(readStops(run).get(stopKey([], 'decision'))?.text).toBe('Timed out')
  })

  it('shows a child step as waiting while its child waits', async () => {
    const demo = demoFor('learn/children')
    if (!demo) throw new Error('missing demo')
    const run: Run<AnyWizardDefinition> = Reflect.apply(demo.wizard.create, demo.wizard, [
      demo.context,
    ])
    await run.start()
    const stops = readStops(run)
    expect(stops.get(stopKey([], 'shipping'))?.text).toBe('Waiting inside')
    expect(stops.get(stopKey(['shipping'], 'street'))?.text).toBe('Waiting for the form')
    run.dispose()
  })
})

const pages = {
  'learn/needs': 'learn/needs',
  'learn/branch': 'learn/branch',
  'learn/forms': 'learn/form',
  'learn/wait': 'learn/wait',
  'learn/failures': 'learn/retry',
  'learn/children': 'learn/children',
  learn: 'learn/steps',
  refund: 'agents/refund',
}

it.each(Object.entries(pages))('%s: every stop finds its lines in the code', (name, file) => {
  const demo = demoFor(name)
  if (!demo) throw new Error(name)
  const content = readFileSync(new URL(`../${file}.ts`, import.meta.url), 'utf8')
  const graph = inspect(demo.wizard)
  const found = findStepSources([{ name: file, content }], graph).map(({ key }) => key)
  expect(found).toEqual(graph.nodes.map(({ path, id }) => stopKey(path, id)))
})

it('finds the steps of an excerpt that leaves out the wizard around them', () => {
  const demo = demoFor('refund')
  if (!demo) throw new Error('missing demo')
  const content = `const order = step({ run })\nconst pay = step({\n  needs: { order },\n})`
  const found = findStepSources([{ name: 'refund.ts', content }], inspect(demo.wizard))
  expect(found.map(({ firstLine, lastLine }) => [firstLine, lastLine])).toEqual([
    [1, 1],
    [2, 4],
  ])
})
