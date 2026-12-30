import { createTestScheduler } from '@openwizard/core/testing'
import { hello } from '../../examples/01-happy-path/src/hello'
import { syncInvoice } from '../../examples/02-recoverable-failure/src/sync-invoice'
import { bookTrip } from '../../examples/03-non-recoverable-compensation/src/book-trip'
import { approval, approvalV2 } from '../../examples/04-resume-from-snapshot/src/approval'
import { addCurrency } from '../../examples/04-resume-from-snapshot/src/migrate'
import { checkout } from '../../examples/05-external-events/src/checkout'
import { order } from '../../examples/06-nested-wizard/src/order'
import { check } from '../check'
import type { RuntimeCase } from '../types'

// Let async dependency calls settle before advancing the virtual clock.
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0))
const minute = 60_000
const hour = 60 * minute

const cases: RuntimeCase[] = [
  {
    wizard: hello,
    title: 'Greet a person by name',
    example: {
      inputs: { Name: 'Ada', Step: 'Greet', Input: 'Text' },
      note: 'The greeting uses the name supplied when the run starts.',
      when: 'Start',
      outcome: 'Hello, Ada!',
    },
    async run() {
      const result = await hello.run({ name: 'Ada' })
      check(result.status === 'done' && result.output === 'Hello, Ada!', 'Incorrect greeting')
      return result.output
    },
  },
]

for (const failures of [0, 1, 2, 3, 4]) {
  cases.push({
    wizard: syncInvoice,
    title:
      failures === 4
        ? 'Recover manually after exhausting retries'
        : `Post on attempt ${failures + 1}`,
    example: {
      inputs: { Retry: failures === 4 ? 'Manual' : 'Auto', Invoice: 'INV-7', Amount: '120' },
      note:
        failures === 4
          ? 'After four failed calls, an operator retries the same invoice with the original key.'
          : 'The ledger retries after 200, 400 and 800 ms. Every call uses the same invoice key.',
      attempts: Array.from({ length: failures + 1 }, (_, i) => i === failures),
      outcome: failures === 4 ? 'Posted on manual retry' : `Posted on try ${failures + 1}`,
    },
    async run() {
      const scheduler = createTestScheduler()
      const keys: string[] = []
      const run = syncInvoice.create(
        { invoiceId: 'INV-7', amount: 120 },
        {
          scheduler,
          deps: {
            ledger: {
              async post(id, amount, { idempotencyKey }) {
                keys.push(idempotencyKey)
                if (keys.length <= failures) throw new Error('Ledger unavailable')
                return { ref: `${id}-${amount}` }
              },
            },
          },
        },
      )
      try {
        check((await run.start()).ok, 'Could not start invoice')
        await settle()
        for (const delay of [200, 400, 800].slice(0, failures)) {
          check(
            run.getState().steps.post.retryAt === scheduler.now() + delay,
            'Wrong retry deadline',
          )
          scheduler.advance(delay)
          await settle()
        }
        if (failures === 4) {
          const state = run.getState()
          check(
            state.status === 'halted' &&
              state.steps.post.error?.data?.code === 'LEDGER_UNAVAILABLE',
            'Missing mapped ledger error',
          )
          check((await run.retry('post')).ok, 'Manual retry refused')
          await settle()
        }
        check(
          keys.length === failures + 1 && keys.every((key) => key === 'invoice:INV-7'),
          'Expected one stable key across attempts',
        )
        const state = run.getState()
        check(
          state.status === 'done' && state.steps.post.output?.ref === 'INV-7-120',
          'Invoice was not posted with the expected amount',
        )
        check(scheduler.pending() === 0, 'Unused retry timer')
        return `${state.output} after ${keys.length} ledger ${keys.length === 1 ? 'call' : 'calls'}`
      } finally {
        run.dispose()
      }
    },
  })
}

const services = ['flight', 'hotel', 'car', 'payment']
for (const failure of [undefined, ...services]) {
  const stage = failure ?? 'payment'
  const reservations = services.slice(0, services.indexOf(stage))
  cases.push({
    wizard: bookTrip,
    title: failure ? `Roll back after a ${failure} failure` : 'Confirm all reservations and charge',
    example: {
      inputs: { Stage: stage, Reserved: String(reservations.length), Total: '900' },
      note: reservations.length
        ? `If this step fails, cancel in reverse order. First cancel the ${reservations.at(-1)}.`
        : 'The flight is the first reservation. A failure leaves nothing to cancel.',
      when: failure ? 'Failure' : 'Charged',
      outcome: !failure
        ? 'Trip confirmed'
        : reservations.length
          ? `Cancel ${[...reservations].reverse().join(' → ')}`
          : 'No reservations',
    },
    async run() {
      const calls: string[] = []
      function request(service: string) {
        calls.push(service)
        if (failure === service) throw new Error(`${service} unavailable`)
        return service
      }
      const cancel = (id: string) => void calls.push(`undo ${id}`)
      const result = await bookTrip.run(
        { tripId: 'T1', total: 900 },
        {
          deps: {
            flights: { reserve: () => ({ pnr: request('flight') }), cancel },
            hotels: { reserve: () => ({ booking: request('hotel') }), cancel },
            cars: { reserve: () => ({ rental: request('car') }), cancel },
            payments: { charge: () => ({ receipt: request('payment') }) },
          },
        },
      )
      if (failure) {
        const index = services.indexOf(failure)
        const undo = services
          .slice(0, index)
          .reverse()
          .map((name) => `undo ${name}`)
        const expected = [...services.slice(0, index + 1), ...undo]
        check(
          result.status === 'failed' && calls.join() === expected.join(),
          `Incorrect rollback order ${calls.join(', ')}`,
        )
      } else {
        check(
          result.status === 'done' &&
            result.output === 'trip T1 booked' &&
            calls.join() === services.join(),
          'Missing reservation or payment',
        )
      }
      return calls.join(', ')
    },
  })
}

for (const version of ['v1', 'EUR', 'USD', 'migrate'] as const) {
  for (const [decision, when, outcome] of [
    ['approved', 'Kim approves', 'Approved'],
    ['rejected', 'Kim rejects', 'Rejected'],
    ['expired', 'No reply', 'Expires at 48h'],
  ] as const) {
    cases.push({
      wizard: version === 'v1' ? approval : approvalV2,
      title: `${version === 'migrate' ? 'Migrate v1 to EUR' : `Resume ${version}`}, ${decision}`,
      example: {
        inputs: {
          Snapshot: version === 'migrate' ? 'v1 → v2' : version === 'v1' ? 'v1' : `v2 ${version}`,
          Amount: version === 'v1' ? '250' : `250 ${version === 'migrate' ? 'EUR' : version}`,
          Limit: '48h',
        },
        note:
          version === 'migrate'
            ? 'Migration adds EUR to the saved request and keeps the original deadline.'
            : 'Resuming after three hours leaves 45 hours to decide. No second request is sent.',
        when,
        outcome,
      },
      async run() {
        const context = { requestId: '42', amount: 250 }
        const requests: string[] = []
        const deps = {
          notifier: {
            async requestApproval(id: string, amount: number) {
              requests.push(`${id}-${amount}`)
              return { ticket: `T-${id}` }
            },
          },
        }
        const options = { deps, scheduler: createTestScheduler() }
        const first =
          version === 'v1' || version === 'migrate'
            ? approval.create(context, options)
            : approvalV2.create({ ...context, currency: version }, options)
        let snapshot: unknown
        try {
          check((await first.start()).ok, 'Could not start approval')
          await settle()
          check(first.getState().status === 'waiting', 'Expected a pending decision')
          snapshot = JSON.parse(JSON.stringify(first.getSnapshot()))
        } finally {
          first.dispose()
        }
        const scheduler = createTestScheduler({ now: 3 * hour })
        const run =
          version === 'v1'
            ? approval.resume(snapshot, { deps, scheduler })
            : approvalV2.resume(snapshot, { deps, scheduler, migrate: addCurrency })
        try {
          scheduler.advance(45 * hour - 1)
          check(
            run.getState().status === 'waiting',
            'Decision expired before the original deadline',
          )
          if (decision === 'expired') {
            scheduler.advance(1)
          } else {
            const sent = await run.send('approval.decided', {
              approved: decision === 'approved',
              by: 'Kim',
            })
            check(sent.ok, 'Could not send approval')
          }
          const currency = version === 'migrate' ? 'EUR' : version
          const suffix = version !== 'v1' && decision === 'approved' ? ` (${currency})` : ''
          const expected =
            decision === 'expired'
              ? 'expired: nobody decided within 48h'
              : `${decision} by Kim${suffix}`
          const state = run.getState()
          check(state.status === 'done' && state.output === expected, `Expected ${expected}`)
          check(requests.join() === '42-250', 'Expected exactly one approval request')
          return state.output
        } finally {
          run.dispose()
        }
      },
    })
  }
}

for (const early of [true, false]) {
  for (const [outcome, when, expected] of [
    ['captured', 'Captured', 'Paid once'],
    ['failed', 'Declined', 'Insufficient funds'],
    ['cancelled', 'Cancelled', 'Late payment refused'],
    ['expired', early ? 'Buffer expires' : 'No payment', 'Expires after 30 min'],
  ] as const) {
    cases.push({
      wizard: checkout,
      title:
        outcome === 'expired'
          ? early
            ? 'A buffered payment expires before review ends'
            : 'No payment for 30 minutes'
          : `${early ? 'During review' : 'After review'}, ${outcome}`,
      example: {
        inputs: {
          Timing: early ? 'Early' : 'Late',
          Review: early ? 'In progress' : 'Complete',
          Buffer: early ? '10 min' : 'None',
        },
        note: early
          ? 'An early payment stays in the inbox for ten minutes. Cancellation takes effect immediately.'
          : 'The payment window lasts 30 minutes after review. A cancelled order refuses late payments.',
        when,
        outcome: expected,
      },
      async run() {
        const scheduler = createTestScheduler()
        const orderId = 'o-1'
        const run = checkout.create({ orderId }, { correlationId: orderId, scheduler })
        const payment = { orderId, paymentId: 'P1', amount: 42 }
        try {
          check((await run.start()).ok, 'Could not start checkout')
          if (!early) check((await run.next()).ok, 'Could not accept review')
          const foreign = await run.send('payment.captured', { ...payment, orderId: 'o-2' })
          check(
            !foreign.ok && foreign.reason === 'dropped',
            'Payment for another order got through',
          )
          if (outcome === 'cancelled') {
            const sent = await run.send('order.cancelled', { orderId, reason: 'customer' })
            check(sent.ok && run.getState().status === 'cancelled', 'Order did not cancel')
            check(
              !(await run.send('payment.captured', payment)).ok,
              'Cancelled order accepted payment',
            )
            return 'Order cancelled and late payment refused'
          }
          if (early || outcome !== 'expired') {
            const sent =
              outcome === 'failed'
                ? await run.send('payment.failed', { reason: 'insufficient funds' })
                : await run.send('payment.captured', payment)
            check(sent.ok && sent.buffered === early, 'Unexpected payment buffering')
          }
          if (early) {
            scheduler.advance(outcome === 'expired' ? 10 * minute : 10 * minute - 1)
            check((await run.next()).ok, 'Could not accept review')
          }
          if (outcome === 'expired') scheduler.advance(30 * minute)
          const expected =
            outcome === 'expired'
              ? 'expired: no payment within 30 minutes'
              : outcome === 'failed'
                ? 'declined: insufficient funds'
                : 'paid (P1)'
          const state = run.getState()
          check(state.status === 'done' && state.output === expected, `Expected ${expected}`)
          check(scheduler.pending() === 0 && !state.inbox.length, 'Event or timer left over')
          return state.output
        } finally {
          run.dispose()
        }
      },
    })
  }
}

for (const warehouse of ['east', 'west'] as const) {
  for (const wire of [false, true]) {
    cases.push({
      wizard: order,
      title: `Ship from the ${warehouse} warehouse via ${wire ? 'parent commands' : 'the child run'}`,
      example: {
        inputs: { Warehouse: warehouse, Order: 'o-2', Total: '30' },
        note: 'The parent charges once before the child ships. Both ways of choosing a warehouse return the same tracking number.',
        when: wire ? 'Parent command' : 'Child run',
        outcome: `Tracking o-2-${warehouse}`,
      },
      async run() {
        const calls: string[] = []
        const run = order.create(
          { orderId: 'o-2', amount: 30 },
          {
            deps: {
              payments: {
                charge(id, amount) {
                  calls.push(`charge ${id} ${amount}`)
                  return { chargeId: 'C1' }
                },
              },
              carrier: {
                async ship(id, from) {
                  calls.push(`ship ${id} ${from}`)
                  return { tracking: `${id}-${from}` }
                },
              },
            },
          },
        )
        try {
          check((await run.start()).ok, 'Could not start order')
          if (wire) {
            const draft = await run.dispatch({
              type: 'child',
              path: ['fulfil'],
              command: { type: 'setInput', step: 'pick', patch: { warehouse } },
            })
            check(draft.ok, 'Child draft was not accepted')
            check(
              (await run.dispatch({ type: 'child', path: ['fulfil'], command: { type: 'next' } }))
                .ok,
              'Could not confirm warehouse',
            )
          } else {
            const child = run.child('fulfil')
            check((await child.setInput('pick', { warehouse })).ok, 'Could not pick warehouse')
            check((await child.next()).ok, 'Could not confirm warehouse')
          }
          await settle()
          const state = run.getState()
          check(
            calls.join() === `charge o-2 30,ship o-2 ${warehouse}`,
            'Expected one charge before shipping',
          )
          check(
            state.status === 'done' && state.output?.tracking === `o-2-${warehouse}`,
            'Receipt missing tracking number',
          )
          return `Receipt with tracking number ${state.output.tracking}`
        } finally {
          run.dispose()
        }
      },
    })
  }
}

export default cases
