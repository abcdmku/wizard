/** One step on its own: what it needs, where it leads, and its state in a child run. */
import { defineWizard } from '@openwizard/core'
import { inspect } from '@openwizard/core/inspect'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { z } from 'zod'
import { type GraphSelection, StepInspector } from '../src'
import { makeRun, pipeline, runToWait, settle } from './fixture'

afterEach(cleanup)

const batch = defineWizard(
  { name: 'batch-inspection', context: z.object({ ids: z.array(z.number()) }), concurrency: 1 },
  ({ step, steps }) => {
    const doubled = step({
      each: ({ context }) => context.ids,
      concurrency: 2,
      run: ({ item }) => item * 2,
      fallback: 'recover',
    })
    return steps(
      {
        doubled,
        join: step({ needs: { doubled }, run: ({ needs }) => needs.doubled.length }),
        recover: step({ run: () => 0 }),
        delay: step({ sleep: '1m', next: 'join' }),
        guarded: step({ needs: { doubled }, when: () => false, run: () => 1 }),
      },
      { start: ['doubled', 'delay'] },
    )
  },
)

it('names what a step needs, where it leads and the rules it follows', async () => {
  const run = batch.create({ ids: [1, 2] })
  const graph = inspect(batch)
  const { container, rerender } = render(
    <StepInspector source={run} step="doubled" graph={graph} />,
  )
  const show = (step: string) => {
    rerender(<StepInspector source={run} step={step} graph={graph} />)
    return container.textContent
  }
  expect(container.textContent).toContain('Not startedIt starts with the run.')
  expect(container.textContent).toContain('Leads toJoinGuardedRecover if it fails')
  expect(container.textContent).toContain('RulesPer item, 2 at a time')
  expect(show('join')).toContain('NeedsDoubled')
  expect(show('join')).toContain('Leads toThe end')
  expect(show('recover')).toContain('It runs if Doubled fails.')
  expect(show('delay')).toContain('RulesSleeps 1m')

  await run.start()
  await run.whenIdle()
  expect(show('delay')).toMatch(/Waits forTime to pass, wakes (in|at) /)
  expect(show('guarded')).toContain('SkippedIts when check returned false.')
  expect(show('doubled')).toMatch(/Done.*Output\[\s+2,\s+4\s+\]/)
  // What a step received is the output of the steps it needs.
  expect(show('join')).toMatch(/Input\{\s+"doubled": \[\s+2,\s+4\s+\]\s+\}/)
  run.dispose()
})

it('reads a step of a child run, before and after the child exists', async () => {
  const { run } = makeRun()
  await runToWait(run)
  const count = (
    <StepInspector source={run} step="count" path={['pack']} graph={inspect(pipeline)} />
  )
  const { container, rerender } = render(count)
  expect(container.textContent).toContain('Pack has not started its child run.')
  await run.send('payment.captured', { paymentId: 'p1' })
  await settle()
  await settle()
  rerender(count)
  expect(container.textContent).toMatch(/CountDone.*Output200/)
  run.dispose()
})

it('turns the steps around it into buttons when the app wants to know', async () => {
  const run = batch.create({ ids: [1] })
  const picked: GraphSelection[] = []
  const graph = inspect(batch)
  const { rerender } = render(<StepInspector source={run} step="join" graph={graph} />)
  expect(screen.queryByRole('button', { name: 'Doubled' })).toBeNull()
  rerender(
    <StepInspector source={run} step="join" graph={graph} onSelect={(step) => picked.push(step)} />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Doubled' }))
  expect(picked).toEqual([{ id: 'doubled', path: [], key: 'doubled' }])
  run.dispose()
})
