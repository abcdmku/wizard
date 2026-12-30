/** The sentence at the top, for the states that are hard to reach by clicking. */
import { defineWizard } from '@openwizard/core'
import { createTestScheduler } from '@openwizard/core/testing'
import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { z } from 'zod'
import { Devtools, type RunSource } from '../src'
import { mappedParent } from './mapped-fixture'

afterEach(cleanup)

const head = (run: RunSource) => {
  render(<Devtools source={run} defaultView={{ open: true }} storageKey={false} />)
  const answer = screen.getByRole('status')
  return {
    text: answer.textContent,
    detail: answer.nextElementSibling?.textContent,
    tone: answer.closest('header')?.querySelector<HTMLElement>('[data-tone]')?.dataset.tone,
  }
}
const context = z.object({})
const scheduler = () => createTestScheduler({ now: 0 })

it('adds up the time a finished run took and shows what it returned', async () => {
  const clock = scheduler()
  const wizard = defineWizard({ name: 'nap', context }, ({ step, steps }) => {
    const nap = step({ sleep: '1200ms' })
    return steps({ nap, wake: step({ needs: { nap }, run: () => 'rested' }) })
  })
  const run = wizard.create({}, { scheduler: clock })
  await run.start()
  clock.advance(1_200)
  await run.whenIdle()
  expect(head(run)).toEqual({ text: 'Done in 1.2 s', detail: 'It returned "rested"', tone: 'done' })
  run.dispose()
})

it('names every event a run waits for at once', async () => {
  const wizard = defineWizard(
    {
      name: 'waits',
      context,
      events: { paid: z.object({}), cancelled: z.object({}), signed: z.object({}) },
    },
    ({ step, steps }) =>
      steps(
        {
          pay: step({
            waitFor: { paid: () => ({ done: 1 }), cancelled: () => ({ done: 0 }) },
          }),
          sign: step({ waitFor: { signed: () => ({ done: 1 }) } }),
        },
        { start: ['pay', 'sign'] },
      ),
  )
  const run = wizard.create({})
  await run.start()
  expect(head(run)).toEqual({
    text: 'Waiting for paid or cancelled',
    detail: 'Also waiting for signed.',
    tone: 'waiting',
  })
  run.dispose()
})

it('says how to go on when a failure halts the run, and that a cancelled run is dead', async () => {
  const wizard = defineWizard({ name: 'halts', context, onFailure: 'halt' }, ({ step, steps }) =>
    steps({
      charge: step({
        label: 'Charge card',
        run: () => {
          throw new Error('card declined')
        },
      }),
    }),
  )
  const run = wizard.create({})
  await run.start()
  await run.whenIdle()
  expect(head(run)).toEqual({
    text: 'Charge card failed: card declined',
    detail: 'The run has halted. Retry or skip Charge card.',
    tone: 'failed',
  })
  cleanup()
  await run.cancel('no longer needed')
  await run.whenIdle()
  expect(head(run)).toEqual({ text: 'Cancelled', detail: 'no longer needed', tone: 'idle' })
  run.dispose()
})

it('says that finished steps were undone', async () => {
  const wizard = defineWizard(
    { name: 'undoes', context, onFailure: 'compensate' },
    ({ step, steps }) => {
      const book = step({ run: () => 'seat', compensate: () => undefined })
      return steps({
        book,
        pay: step({
          needs: { book },
          run: () => {
            throw new Error('no funds')
          },
        }),
      })
    },
  )
  const run = wizard.create({})
  await run.start()
  await run.whenIdle()
  expect(head(run)).toEqual({
    text: 'Pay failed: no funds',
    detail: 'The run undid its finished steps and ended.',
    tone: 'failed',
  })
  run.dispose()
})

it('names the step that a manual wizard holds back', async () => {
  const wizard = defineWizard({ name: 'manual', context, autoRun: 'manual' }, ({ step, steps }) =>
    steps({ send: step({ run: () => 1 }) }),
  )
  const run = wizard.create({})
  await run.start()
  expect(head(run).text).toBe('Send is held back')
  expect(screen.getByRole('region', { name: 'Step' }).textContent).toContain(
    'This wizard starts steps by hand.',
  )
  run.dispose()
})

it('finds the wait inside a mapped child and counts its twins', async () => {
  const run = mappedParent.create({ names: ['ada', 'grace'] })
  await run.start()
  await run.whenIdle()
  expect(head(run)).toEqual({
    text: 'Waiting for the Form',
    detail: 'Inside Batch, item 0, then 0. 1 other waits for the same.',
    tone: 'waiting',
  })
  run.dispose()
})
