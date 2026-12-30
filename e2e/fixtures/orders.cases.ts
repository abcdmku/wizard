import { createTestScheduler } from '@openwizard/core/testing'
import { checkoutWizard } from '../../examples/08-react-mirror/src/checkout'
import { checkout } from '../../examples/09-mermaid/src/checkout'
import { orderWorkflow } from '../../examples/11-order-workflow/src/order-workflow'
import { refund } from '../../packages/docs/snippets/agents/refund'
import { check } from '../check'
import type { RuntimeCase } from '../types'

const cases: RuntimeCase[] = []
// Let the promises returned by the in-memory services settle before advancing virtual time.
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

for (const express of [false, true]) {
  for (const failures of [0, 1, 2]) {
    for (const decline of failures === 2 ? [false] : [false, true]) {
      const outcome = failures === 2 ? 'out of stock' : decline ? 'declined' : 'paid'
      cases.push({
        wizard: checkoutWizard,
        title: `${express ? 'Express' : 'Standard'} shipping, ${failures ? 'retry stock, ' : ''}${outcome}`,
        example: {
          inputs: {
            Shipping: express ? 'Express' : 'Standard',
            Total: '45',
            'Stock retry': '400 ms',
          },
          note: 'Stock must be reserved before payment. A declined charge releases the reservation.',
          when:
            failures === 2
              ? 'No stock'
              : `${failures ? 'Retry' : 'First try'} · ${decline ? 'declined' : 'paid'}`,
          outcome:
            failures === 2 ? 'Payment skipped' : decline ? 'Stock released' : 'Receipt issued',
        },
        async run() {
          const scheduler = createTestScheduler()
          let attempts = 0
          const charges: string[] = []
          const run = checkoutWizard.create(
            { cartId: 'cart', total: 45 },
            {
              scheduler,
              deps: {
                inventory: {
                  async reserve(cartId) {
                    if (++attempts <= failures) throw new Error('No stock')
                    return { reservationId: `reserved-${cartId}` }
                  },
                },
                payments: {
                  async charge(token, amount) {
                    charges.push(`${token}:${amount}`)
                    if (decline) throw new Error('Declined')
                    return { chargeId: 'charge-1' }
                  },
                },
              },
            },
          )
          try {
            check((await run.start()).ok, 'Could not open checkout')
            const address = { name: 'Kay', address: '1 Main St', express }
            check((await run.setInput('shipping', address)).ok, 'Shipping draft refused')
            check((await run.next()).ok, 'Shipping failed validation')
            const payment = { paymentToken: 'tok_demo', last4: '1234' }
            check((await run.setInput('payment', payment)).ok, 'Payment draft refused')
            check((await run.next()).ok, 'Payment failed validation')
            if (failures) {
              await settle()
              check(run.getState().steps.reserve.retryAt === 400, 'Wrong stock retry time')
              scheduler.advance(400)
            }
            const result = await run.awaitOutcome()
            check(attempts === (failures ? 2 : 1), 'Unexpected stock attempts')
            check(charges.join() === (failures === 2 ? '' : 'tok_demo:45'), 'Wrong charges')
            if (outcome !== 'paid') {
              check(result.status === 'failed', 'Unexpected checkout success')
              if (decline)
                check(run.getState().steps.reserve.status === 'compensated', 'Stock retained')
              return decline ? 'Decline released stock' : 'No stock, payment skipped'
            }
            check(result.status === 'done', 'Expected a receipt')
            const receipt = run.getState().steps.receipt.output
            check(
              receipt?.express === express && receipt.reservationId === 'reserved-cart',
              'Incorrect shipping',
            )
            check(receipt.chargeId === 'charge-1' && receipt.total === 45, 'Incorrect payment')
            return `${receipt.customer} paid ${receipt.total} with ${receipt.express ? 'express' : 'standard'} shipping`
          } finally {
            run.dispose()
          }
        },
      })
    }
  }
}

for (const capture of [true, false]) {
  cases.push({
    wizard: checkout,
    title: capture
      ? 'Payment captured, child creates a shipping label'
      : 'Payment expired, no shipment',
    example: {
      inputs: { Payment: capture ? 'Captured' : 'Expired', Cart: 'cart-42', Window: '15 min' },
      note: 'The audit finishes while the order waits for payment. Only a captured payment starts the shipping workflow.',
      when: capture ? 'Paid in time' : 'No callback',
      outcome: capture ? 'Label and receipt issued' : 'No shipping label',
    },
    async run() {
      const scheduler = createTestScheduler()
      const labels: string[] = []
      const run = checkout.create(
        { cartId: 'cart-42' },
        {
          scheduler,
          deps: {
            inventory: { reserve: async () => ({ reservationId: 'reserved' }) },
            shipping: {
              async createLabel(orderId) {
                labels.push(orderId)
                return { trackingId: 'tracking-42' }
              },
            },
          },
        },
      )
      try {
        check((await run.start()).ok, 'Could not start checkout')
        check((await run.setInput('shipping', { address: '1 Main St' })).ok, 'Draft rejected')
        check((await run.next()).ok, 'Shipping rejected')
        check((await run.awaitOutcome()).status === 'waiting', 'Expected payment wait')
        check(
          run.getState().steps.audit.status === 'done',
          'Audit did not finish alongside the wait',
        )
        if (capture) {
          const sent = await run.send('payment.captured', { paymentId: 'pay-42' })
          check(sent.ok && sent.delivered.includes('awaitPayment'), 'Capture missed the wait')
        } else scheduler.advance(15 * 60_000)
        check((await run.awaitOutcome()).status === 'done', 'Checkout did not finish')
        const { receipt, declined, expired, fulfil } = run.getState().steps
        check(labels.join() === (capture ? 'cart-42' : ''), 'Unexpected shipping labels')
        if (capture) {
          check(receipt.status === 'done' && declined.status === 'skipped', 'Wrong payment branch')
          check(fulfil.output?.trackingId === 'tracking-42', 'Missing child result')
          return `Receipt issued with ${fulfil.output.trackingId}`
        }
        check(expired.status === 'done' && declined.status === 'done', 'Missed timeout')
        return 'Payment expired after 15 minutes without creating a shipping label'
      } finally {
        run.dispose()
      }
    },
  })
}

const orderResults = {
  shipped: ['Shipped', 'Tracking received'],
  pending: ['No callback', 'Paid · pending after 24h'],
  declined: ['Declined', 'Release stock'],
  'shipment rejected': ['No carrier', 'Refund and release stock'],
  exhausted: ['All tries fail', 'Release stock'],
} as const

for (const failures of [0, 1, 2, 3, 4]) {
  const outcomes =
    failures === 4
      ? (['exhausted'] as const)
      : (['shipped', 'pending', 'declined', 'shipment rejected'] as const)
  for (const outcome of outcomes) {
    cases.push({
      wizard: orderWorkflow,
      title: `${failures} payment ${failures === 1 ? 'outage' : 'outages'}, ${outcome}`,
      example: {
        inputs: {
          Outages: `${failures} ${failures === 1 ? 'outage' : 'outages'}`,
          'Charge tries': String(Math.min(failures + 1, 4)),
          Total: '35',
        },
        note:
          failures === 4
            ? 'After four failed charges, the order releases stock without requesting shipment.'
            : 'A payment outage can trigger up to three retries. A hard decline ends the order immediately.',
        when: orderResults[outcome][0],
        outcome: orderResults[outcome][1],
      },
      async run() {
        const scheduler = createTestScheduler()
        const actions: string[] = []
        const chargeKeys: string[] = []
        const context = { orderId: 'o42', lines: [{ sku: 'hat', quantity: 1 }], total: 35 }
        const run = orderWorkflow.create(context, {
          scheduler,
          correlationId: context.orderId,
          deps: {
            inventory: {
              reserve: async () => ({ reservationId: 'r1' }),
              async release(id) {
                actions.push(`release ${id}`)
              },
            },
            payments: {
              async charge(_id, _total, { idempotencyKey }) {
                chargeKeys.push(idempotencyKey)
                if (chargeKeys.length <= failures) throw new Error('Payment unavailable')
                if (outcome === 'declined') throw new Error('Declined')
                return { paymentId: 'p1' }
              },
              async refund(id) {
                actions.push(`refund ${id}`)
              },
            },
            fulfilment: {
              async request() {
                actions.push('ship')
                if (outcome === 'shipment rejected') throw new Error('No carrier')
                return { requestId: 's1' }
              },
            },
          },
        })
        try {
          check((await run.start()).ok, 'Could not start order')
          for (const ms of [200, 400, 800].slice(0, failures)) {
            await settle()
            check(
              run.getState().steps.charge.retryAt === scheduler.now() + ms,
              'Wrong charge backoff',
            )
            scheduler.advance(ms)
          }
          const result = await run.awaitOutcome()
          check(chargeKeys.length === Math.min(failures + 1, 4), 'Unexpected charge attempts')
          check(
            chargeKeys.every((key) => key === 'order:o42:payment-charge'),
            'Charge key changed',
          )
          if (
            outcome === 'declined' ||
            outcome === 'exhausted' ||
            outcome === 'shipment rejected'
          ) {
            check(result.status === 'failed', 'Expected order failure')
            const expected =
              outcome === 'shipment rejected' ? 'ship,refund p1,release r1' : 'release r1'
            check(actions.join() === expected, 'Wrong compensation order')
            return `Order failed. Performed ${actions.join(', ')}`
          }
          check(result.status === 'waiting', 'Expected a carrier wait')
          const shipment = {
            orderId: context.orderId,
            shipmentId: 's1',
            trackingUrl: 'https://example.org/s1',
          }
          const other = await run.send('shipment.ready', { ...shipment, orderId: 'other' })
          check(!other.ok && other.reason === 'dropped', 'Accepted another order’s shipment')
          if (outcome === 'shipped') {
            check((await run.send('shipment.ready', shipment)).ok, 'Refused this order’s shipment')
          } else scheduler.advance(24 * 60 * 60_000)
          const final = await run.awaitOutcome()
          check(final.status === 'done' && actions.join() === 'ship', 'Unexpected reversal')
          const expected =
            outcome === 'shipped'
              ? 'shipped (s1; https://example.org/s1)'
              : 'paid; shipment is still pending'
          check(final.output === `order o42 ${expected}`, 'Incorrect shipment outcome')
          return final.output
        } finally {
          run.dispose()
        }
      },
    })
  }
}

const orderTotal = 250
for (const amount of [99, 100, 900]) {
  const by = amount < 100 ? 'policy' : 'manager'
  const value = Math.min(orderTotal, amount)
  for (const [failures, outcome] of [
    'Paid on first try',
    'Paid after 1 retry',
    'Paid after 2 retries',
    'Refund halted',
  ].entries()) {
    cases.push({
      wizard: refund,
      title: `Request ${amount}, ${by} approval, ${failures === 3 ? 'retries exhausted' : `attempt ${failures + 1}`}`,
      example: {
        inputs: {
          Request: `$${amount}`,
          Approval: by === 'policy' ? 'Automatic' : 'Manager',
          Refund: `$${value}`,
        },
        note:
          amount > value
            ? `The refund is capped at the $${orderTotal} order total.`
            : by === 'policy'
              ? 'Refunds under $100 go through automatically.'
              : 'At $100, payment waits for manager approval.',
        attempts: Array.from({ length: Math.min(failures + 1, 3) }, (_, i) => i === failures),
        outcome,
      },
      async run() {
        const scheduler = createTestScheduler()
        const requests: string[] = []
        const run = refund.create(
          { orderId: 'o1' },
          {
            scheduler,
            deps: {
              orders: { find: async () => ({ total: orderTotal }) },
              payments: {
                async refund(id, value, { idempotencyKey }) {
                  requests.push(`${id}:${value}:${idempotencyKey}`)
                  if (requests.length <= failures) throw new Error('Payment outage')
                  return { refundId: 'r1' }
                },
              },
            },
          },
        )
        try {
          check((await run.start()).ok, 'Could not start refund')
          check(
            (await run.setInput('request', { amount, reason: 'Missing' })).ok,
            'Request rejected',
          )
          check((await run.next()).ok, 'Request invalid')
          if (by === 'manager') {
            check((await run.awaitOutcome()).status === 'waiting', 'No approval wait')
            check(requests.length === 0, 'Paid before approval')
            check((await run.send('refund.approved', { by })).ok, 'Manager approval rejected')
          }
          for (const ms of [200, 400].slice(0, failures)) {
            await settle()
            check(run.getState().steps.pay.retryAt === scheduler.now() + ms, 'Wrong refund backoff')
            scheduler.advance(ms)
          }
          const result = await run.awaitOutcome()
          check(requests.length === Math.min(failures + 1, 3), 'Wrong number of refund attempts')
          check(
            requests.every((request) => request === `o1:${value}:refund:o1`),
            'Wrong payment amount or key',
          )
          if (failures === 3) {
            check(result.status === 'halted', 'Did not halt when retries ran out')
            return `Refund halted after ${requests.length} attempts`
          }
          check(result.status === 'done', 'Refund did not finish')
          const paid = run.getState().steps.pay.output
          check(paid?.amount === value && paid.approvedBy === by, 'Wrong refund receipt')
          return `Refunded $${paid.amount} with ${paid.approvedBy} approval`
        } finally {
          run.dispose()
        }
      },
    })
  }
}

export default cases
