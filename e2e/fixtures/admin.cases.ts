import { fulfilment } from '../../examples/14-admin/src/fulfilment'
import { check } from '../check'
import type { RuntimeCase } from '../types'

const cases: RuntimeCase[] = []

for (const quantity of [1, 3]) {
  for (const paid of [true, false]) {
    cases.push({
      wizard: fulfilment,
      title: `${quantity} ordered, payment ${paid ? 'confirmed' : 'sent without an amount'}`,
      example: {
        inputs: { Item: 'Tea', Quantity: String(quantity), Price: '12' },
        note: 'The order ships only after the provider confirms the charge. An event with a missing field changes nothing.',
        when: paid ? 'Payment confirmed' : 'Amount missing',
        outcome: paid ? 'Order shipped' : 'Still waiting',
      },
      async run() {
        const run = fulfilment.create({ sku: 'tea', quantity })
        try {
          check((await run.start()).ok, 'Could not start the order')
          check((await run.awaitOutcome()).status === 'waiting', 'Shipped before the payment')
          if (!paid) {
            // A provider can send anything, so the payload is not the declared type here.
            const incomplete = { paymentId: 'pay-1' } as { paymentId: string; amount: number }
            check(!(await run.send('payment.captured', incomplete)).ok, 'Incomplete event accepted')
            check(run.getState().steps.ship.status === 'idle', 'Shipped without a payment')
            return 'Event refused, order still waits for its payment'
          }
          const payment = { paymentId: 'pay-1', amount: quantity * 12 }
          const sent = await run.send('payment.captured', payment)
          check(sent.ok && sent.delivered.includes('payment'), 'Payment missed the wait')
          check((await run.awaitOutcome()).status === 'done', 'Order did not finish')
          const shipped = run.getState().steps.ship.output
          check(shipped === `${quantity} of tea on the way`, 'Wrong order shipped')
          return shipped
        } finally {
          run.dispose()
        }
      },
    })
  }
}

export default cases
