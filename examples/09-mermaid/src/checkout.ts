import { boundary, defineWizard } from '@openwizard/core'
import { z } from 'zod'

/** Services outside the wizard that tasks call through deps. */
export interface Deps {
  inventory: { reserve(cartId: string): Promise<{ reservationId: string }> }
  shipping: { createLabel(orderId: string): Promise<{ trackingId: string }> }
}

export const fulfilment = defineWizard(
  {
    name: 'fulfilment',
    description: 'Creates a shipping label and returns its tracking id.',
    context: z.object({ orderId: z.string() }),
    deps: boundary.trusted<Deps>(),
  },
  ({ step, steps }) => {
    const label = step({
      description: 'Asks the shipping service to create a label for the order.',
      run: ({ context, deps }) => deps.shipping.createLabel(context.orderId),
    })
    const done = step({
      description: 'Returns the tracking ID to checkout.',
      needs: { label },
      run: ({ needs }) => ({ trackingId: needs.label.trackingId }),
    })
    return steps({ label, done })
  },
)

/** Views, fan-out, a timeout, a join, declared routing and a nested wizard. */
export const checkout = defineWizard(
  {
    name: 'checkout',
    description: 'Reserves stock, waits for payment while an audit runs, then fulfils or declines.',
    context: z.object({ cartId: z.string() }),
    events: { 'payment.captured': z.object({ paymentId: z.string() }) },
    deps: boundary.trusted<Deps>(),
  },
  ({ step, view, child, steps }) => {
    const audit = step({
      description: 'Records the audit while checkout waits for payment.',
      run: async () => ({ audited: true }),
    })
    const awaitPayment = step({
      description: 'Accepts a capture event for up to 15 minutes.',
      waitFor: { 'payment.captured': ({ payload }) => ({ done: payload }) },
      timeout: { after: '15m', next: 'expired' },
    })
    return steps(
      {
        shipping: view({
          description: 'Collects the shipping address before reserving stock.',
          input: z.object({ address: z.string().min(1) }),
          next: 'reserve',
        }),
        reserve: step({
          description: 'Reserves the cart and starts the payment wait and audit together.',
          run: ({ context, deps }) => deps.inventory.reserve(context.cartId),
          next: ['awaitPayment', 'audit'],
        }),
        audit,
        awaitPayment,
        route: step({
          description: 'After the audit, fulfil a paid order or decline it if the wait timed out.',
          needs: { audit, payment: { optional: awaitPayment } },
          targets: ['fulfil', 'declined'],
          next: ({ needs }) => (needs.payment ? 'fulfil' : 'declined'),
        }),
        fulfil: child(fulfilment, {
          description: 'Uses the cart ID as the order ID for the shipping wizard.',
          context: ({ context }) => ({ orderId: context.cartId }),
          next: 'receipt',
        }),
        receipt: step({ description: 'Ends checkout after shipping.', run: () => undefined }),
        declined: step({ description: 'Ends checkout without shipping.', run: () => undefined }),
        expired: step({ description: 'Marks the payment wait as expired.', run: () => undefined }),
      },
      { start: 'shipping' },
    )
  },
)
