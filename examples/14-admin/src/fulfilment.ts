import { defineWizard } from '@openwizard/core'
import { z } from 'zod'

/** The wizard behind the API: an order waits for its payment, then ships. */
export const fulfilment = defineWizard(
  {
    name: 'orders',
    description: 'Waits for the payment provider to confirm the charge, then ships the order.',
    context: z.object({
      sku: z.string().describe('What was ordered'),
      quantity: z.number().int().positive(),
    }),
    events: {
      'payment.captured': z.object({ paymentId: z.string(), amount: z.number() }),
    },
  },
  ({ step, steps }) => {
    const payment = step({
      description: 'The payment provider confirms the charge',
      waitFor: { 'payment.captured': () => ({ done: true }) },
    })
    const ship = step({
      needs: { payment },
      run: ({ context }) => `${context.quantity} of ${context.sku} on the way`,
    })
    return steps({ payment, ship })
  },
)
