/** Hiding values everywhere they could turn up, and drawing them the way an app wants. */
import { defineWizard } from '@openwizard/core'
import { inspect } from '@openwizard/core/inspect'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { z } from 'zod'
import { Devtools, EventLog, StepInspector, Timeline, type ValueOrigin } from '../src'

const SECRET = '4242-4242'
const payment = defineWizard(
  { name: 'payment', context: z.object({ card: z.string() }) },
  ({ step, view, steps }) => {
    const charge = step({
      run: ({ context, progress }) => {
        progress({ card: context.card })
        return { card: context.card, cents: 1200 }
      },
    })
    const receipt = step({ needs: { charge }, run: ({ needs }) => needs.charge })
    const refund = step({
      needs: { receipt },
      run: ({ needs }) => {
        throw new Error(`the bank refused ${needs.receipt.card}`)
      },
    })
    return steps(
      { charge, receipt, refund, form: view({ input: z.object({}) }) },
      { start: 'charge' },
    )
  },
)
/** Hides by name, and a message by what it holds. */
const redact = (key: string, value: unknown) =>
  key === 'card' || (typeof value === 'string' && value.includes(SECRET)) ? 'hidden' : value

const open = { defaultView: { open: true }, storageKey: false } as const
const copied: string[] = []
beforeEach(() => {
  copied.length = 0
  vi.stubGlobal('navigator', {
    ...navigator,
    clipboard: { writeText: async (text: string) => void copied.push(text) },
  })
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

async function failedRun() {
  const context = { card: SECRET }
  const run = payment.create(context)
  await run.start()
  await run.whenIdle()
  return { run, context }
}

it('shows a hidden value nowhere: not in a sentence, a tooltip, a box or a copied trace', async () => {
  const { run, context } = await failedRun()
  const { container } = render(
    <Devtools source={run} context={context} {...open} redact={redact} />,
  )
  await waitFor(() => expect(container.textContent).toContain('charge done'))
  for (const title of ['Charge', 'Receipt', 'Refund']) {
    fireEvent.click(screen.getByRole('treeitem', { name: new RegExp(`^${title}`) }))
    expect(container.innerHTML).not.toContain(SECRET)
  }
  expect(screen.getByRole('status').textContent).toBe('Refund failed: hidden')
  fireEvent.click(screen.getByRole('treeitem', { name: /^Receipt/ }))
  expect(screen.getByRole('region', { name: 'Input' }).textContent).toContain('"card": "hidden"')
  expect(screen.getByRole('region', { name: 'Output' }).textContent).toContain('"cents": 1200')
  // Going back in time shows the past with the same rules.
  fireEvent.click(screen.getByRole('button', { name: /receipt done/ }))
  expect(container.innerHTML).not.toContain(SECRET)
  for (const name of ['Copy the trace', 'Copy the output'])
    fireEvent.click(screen.getByRole('button', { name }))
  await waitFor(() => expect(copied).toHaveLength(2))
  expect(copied.join('\n')).not.toContain(SECRET)
  expect(copied[0]).toContain('charge done')
  run.dispose()
})

it('hides values in every part that stands alone, also in progress that is never stored', async () => {
  const context = { card: SECRET }
  const run = payment.create(context)
  const { container } = render(
    <>
      <EventLog source={run} redact={redact} />
      <Timeline source={run} context={context} redact={redact} />
      <StepInspector source={run} step="charge" graph={inspect(payment)} redact={redact} />
      <StepInspector source={run} step="refund" graph={inspect(payment)} redact={redact} />
    </>,
  )
  await run.start()
  await run.whenIdle()
  await waitFor(() => expect(container.textContent).toContain('refund attempt 1 failed: hidden'))
  expect(container.textContent).toContain('charge progress {"card":"hidden"}')
  expect(container.innerHTML).not.toContain(SECRET)
  run.dispose()
})

it('survives a rule that throws the shape of an error away', async () => {
  const { run } = await failedRun()
  render(
    <Devtools source={run} {...open} redact={(key, value) => (key === 'error' ? null : value)} />,
  )
  expect(screen.getByRole('status').textContent).toBe('Refund failed: hidden')
  run.dispose()
})

it('draws a value the way the app wants, and keeps the JSON view for the rest', async () => {
  const { run } = await failedRun()
  const seen: ValueOrigin[] = []
  const { container } = render(
    <StepInspector
      source={run}
      step="receipt"
      graph={inspect(payment)}
      renderValue={(value, origin) => {
        seen.push(origin)
        return origin.field === 'output' &&
          typeof value === 'object' &&
          value &&
          'cents' in value ? (
          <b>{Number(value.cents) / 100} euro</b>
        ) : undefined
      }}
    />,
  )
  expect(screen.getByRole('region', { name: 'Output' }).textContent).toContain('12 euro')
  expect(container.querySelector('pre')?.textContent).toContain('"charge"')
  expect(seen).toContainEqual({ step: 'receipt', path: [], field: 'output' })
  run.dispose()
})
