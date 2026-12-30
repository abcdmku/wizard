import { createTestScheduler } from '@openwizard/core/testing'
import { fulfillmentFlow } from '../../systems/03-fulfillment/packages/domain/src/workflow'
import {
  flush,
  fraud,
  inventoryReserved,
  makeRun,
  NOW,
  ORDER_ID,
  paymentAuthorized,
  paymentCaptured,
  shipmentSucceeded,
} from '../../systems/03-fulfillment/tests/support/fulfillment'
import { check } from '../check'
import type { RuntimeCase } from '../types'

const outcomes = ['success', 'failure', 'timeout'] as const
type Outcome = (typeof outcomes)[number]
const routes = [
  'cancel order',
  'review rejected',
  'review timeout',
  'capture retries exhausted',
  'capture failure',
  'capture timeout',
  'shipment failure',
  'shipment timeout',
  'early carrier callback',
  'order shipped',
] as const
type Route = (typeof routes)[number] | 'readiness failed'
const outcomesByRoute = {
  'cancel order': ['Customer cancels', 'Void and release'],
  'review rejected': ['Fraud rejected', 'Void and release'],
  'review timeout': ['Review expires', 'Void and release'],
  'capture retries exhausted': ['4 capture errors', 'Void and release'],
  'capture failure': ['Capture declined', 'Void and release'],
  'capture timeout': ['Capture expires', 'Void and release'],
  'shipment failure': ['Carrier declines', 'Cancel, refund and release'],
  'shipment timeout': ['Shipping expires', 'Cancel, refund and release'],
  'early carrier callback': ['Early callback', 'Ship once · TRACK-1'],
  'order shipped': ['Carrier accepts', 'Ship once · TRACK-1'],
} as const

function comparison(
  payment: Outcome,
  stock: Outcome,
  stockFirst: boolean,
  route: Route,
): RuntimeCase['example'] {
  const ready = route !== 'readiness failed'
  const neither = payment === 'timeout' && stock === 'timeout'
  const [when, outcome] = ready
    ? outcomesByRoute[route]
    : ([
        `Pay ${payment} · stock ${stock}`,
        payment === 'success'
          ? 'Void payment'
          : stock === 'success'
            ? 'Release stock'
            : 'Stop before review',
      ] as const)
  return {
    inputs: {
      First: neither ? 'Neither' : stockFirst ? 'Stock' : 'Payment',
      Replies: neither ? 'None' : payment === 'timeout' || stock === 'timeout' ? 'One' : 'Both',
      Review: ready ? 'Start' : 'Skip',
    },
    note: ready
      ? 'Both partners confirmed. A failure before capture voids the payment. A shipping failure requires a refund.'
      : 'Both partners must confirm within two minutes. Only completed reservations or authorizations need to be reversed.',
    when,
    outcome,
  }
}

const failureCodes: Partial<Record<Route, string>> = {
  'review rejected': 'FRAUD_REJECTED',
  'review timeout': 'FRAUD_REVIEW_TIMEOUT',
  'capture timeout': 'PAYMENT_CAPTURE_TIMEOUT',
  'capture failure': 'DECLINED',
  'shipment failure': 'DECLINED',
  'shipment timeout': 'SHIPMENT_TIMEOUT',
}

// Both partner requests start together. Try both callback orders whenever both respond.
function* orders(): Generator<RuntimeCase> {
  for (const payment of outcomes) {
    for (const stock of outcomes) {
      const ready = payment === 'success' && stock === 'success'
      const bothReply = payment !== 'timeout' && stock !== 'timeout'
      for (const stockFirst of bothReply ? [false, true] : [payment === 'timeout']) {
        const pair = [`payment ${payment}`, `stock ${stock}`]
        if (stockFirst) pair.reverse()
        for (const route of ready ? routes : (['readiness failed'] as const)) {
          yield {
            wizard: fulfillmentFlow,
            title: `${pair.join(', ')}, ${route}`,
            example: comparison(payment, stock, stockFirst, route),
            run: () => fulfill(payment, stock, stockFirst, route),
          }
        }
      }
    }
  }
}

async function fulfill(payment: Outcome, stock: Outcome, stockFirst: boolean, route: Route) {
  const calls: string[] = []
  const scheduler = createTestScheduler({ now: Date.parse(NOW) })
  const run = makeRun(calls, { scheduler, captureFails: route === 'capture retries exhausted' })
  const refused = { code: 'DECLINED', reason: 'Partner declined the request' }
  const authorization = async () => {
    if (payment === 'timeout') return
    const callback = paymentAuthorized()
    const reply =
      payment === 'success'
        ? await run.send(callback.type, callback)
        : await run.send('payment.authorization.failed', {
            ...callback,
            type: 'payment.authorization.failed',
            data: refused,
          })
    check(reply.ok, 'Authorization callback rejected')
  }
  const reservation = async () => {
    if (stock === 'timeout') return
    const callback = inventoryReserved()
    const reply =
      stock === 'success'
        ? await run.send(callback.type, callback)
        : await run.send('inventory.reservation.failed', {
            ...callback,
            type: 'inventory.reservation.failed',
            data: refused,
          })
    check(reply.ok, 'Inventory callback rejected')
  }
  const shipment = async () => {
    const callback = shipmentSucceeded()
    const reply =
      route === 'shipment failure'
        ? await run.send('shipping.shipment.failed', {
            ...callback,
            type: 'shipping.shipment.failed',
            data: refused,
          })
        : await run.send(callback.type, callback)
    check(reply.ok, 'Carrier callback rejected')
  }
  try {
    check((await run.start()).ok, 'Could not start the order')
    await run.awaitOutcome()
    for (const respond of stockFirst
      ? [reservation, authorization]
      : [authorization, reservation]) {
      await respond()
    }
    if (payment === 'timeout' || stock === 'timeout') scheduler.advance(120_000)
    await run.awaitOutcome()
    const readiness = run.getState().context
    const status = { success: 'authorized', failure: 'failed', timeout: 'timed_out' }
    check(readiness.paymentAuthorization.state === status[payment], 'Wrong authorization state')
    check(
      readiness.inventoryReservation.state === (stock === 'success' ? 'reserved' : status[stock]),
      'Wrong reservation state',
    )
    if (route !== 'readiness failed') {
      check(run.getState().steps.waitFraudReview.status === 'active', 'No fraud review after join')
      if (route === 'cancel order') {
        const cancelled = await run.send('order.cancelled', {
          orderId: ORDER_ID,
          reason: 'Changed plans',
          cancelledBy: 'customer-alice',
          cancelledAt: NOW,
        })
        check(cancelled.ok, 'Could not cancel the order')
      } else if (route === 'review timeout') {
        scheduler.advance(900_000)
      } else {
        const decision = route === 'review rejected' ? 'reject' : 'approve'
        check((await run.send('fraud.reviewed', fraud(decision))).ok, 'Review event rejected')
      }
    }
    if (route === 'capture retries exhausted') {
      for (const delay of [200, 400, 800]) {
        await flush()
        scheduler.advance(delay)
      }
      check(
        calls.filter((c) => c === `capture:order:${ORDER_ID}:capture-payment`).length === 4,
        'Expected four capture attempts with the same key',
      )
    }
    await run.awaitOutcome()
    const shipped = route === 'order shipped' || route === 'early carrier callback'
    const shipping = shipped || route === 'shipment timeout' || route === 'shipment failure'
    if (route === 'capture timeout') scheduler.advance(120_000)
    if (route === 'capture failure') {
      const reply = await run.send('payment.capture.failed', {
        ...paymentCaptured(),
        type: 'payment.capture.failed',
        data: refused,
      })
      check(reply.ok, 'Capture failure callback rejected')
    }
    if (shipping) {
      check(run.getState().steps.waitPaymentCapture.status === 'active', 'Capture did not start')
      if (route === 'early carrier callback') await shipment()
      check((await run.send('payment.capture.succeeded', paymentCaptured())).ok, 'Capture rejected')
      await run.awaitOutcome()
      if (route === 'shipment timeout') scheduler.advance(300_000)
      else if (route !== 'early carrier callback') await shipment()
    }
    const result = await run.awaitOutcome()
    const expected = shipped ? 'done' : route === 'cancel order' ? 'cancelled' : 'failed'
    check(result.status === expected, `Expected ${expected}, got ${result.status}`)
    const code = failureCodes[route]
    if (code) check(run.getState().context.lastFailure?.code === code, `Expected ${code}`)
    const actions = calls.map((call) => call.split(':')[0])
    const expectCalls = (action: string, expected: boolean) => {
      const count = actions.filter((item) => item === action).length
      check(
        count === Number(expected),
        `Expected ${Number(expected)} ${action} calls, got ${count}`,
      )
    }
    expectCalls('authorize', true)
    expectCalls('reserve', true)
    expectCalls('shipment', shipping)
    expectCalls('void', !shipping && payment === 'success')
    expectCalls('release', !shipped && stock === 'success')
    expectCalls('refund', !shipped && shipping)
    expectCalls('cancel-shipment', !shipped && shipping)
    if (result.status === 'done') {
      check(run.getState().context.shipment.trackingNumber === 'TRACK-1', 'Missing tracking number')
      return 'Order shipped with tracking number TRACK-1'
    }
    return `Order ${result.status}. Partner calls: ${actions.join(', ')}`
  } finally {
    run.dispose()
  }
}

export default [...orders()]
