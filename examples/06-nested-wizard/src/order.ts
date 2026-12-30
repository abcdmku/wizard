import { boundary, defineWizard } from '@openwizard/core'
import { z } from 'zod'

/** Services shared by the parent and child wizards. */
export interface Deps {
  payments: { charge(orderId: string, amount: number): { chargeId: string } }
  carrier: { ship(orderId: string, warehouse: 'east' | 'west'): Promise<{ tracking: string }> }
}

export const fulfilment = defineWizard(
  {
    name: 'fulfilment',
    description: 'Lets a person pick a warehouse, then ships the order from it.',
    // The parent supplies orderId; the child's boundary fills the default warehouse.
    context: z.object({
      orderId: z.string(),
      warehouse: z.enum(['east', 'west']).default('east'),
    }),
    deps: boundary.trusted<Deps>(),
  },
  ({ step, view, steps }) =>
    steps(
      {
        pick: view({
          description: 'Asks the operator to choose the east or west warehouse.',
          input: z.object({ warehouse: z.enum(['east', 'west']) }),
          exit: ({ output, update }) => update({ warehouse: output.warehouse }),
          next: 'ship',
        }),
        // The last step's result, the tracking number, is the child's output.
        ship: step({
          description:
            'Asks the carrier to ship from that warehouse and returns the tracking number.',
          run: ({ context, deps }) => deps.carrier.ship(context.orderId, context.warehouse),
        }),
      },
      { start: 'pick' },
    ),
)

export const order = defineWizard(
  {
    name: 'order',
    description: 'Charges an order, runs fulfilment as a child wizard, and returns a receipt.',
    context: z.object({ orderId: z.string(), amount: z.number().positive() }),
    deps: boundary.trusted<Deps>(),
  },
  ({ step, child, steps }) => {
    const pay = step({
      description: 'Charges the order amount before the warehouse can ship it.',
      run: ({ context, deps }) => deps.payments.charge(context.orderId, context.amount),
      next: 'fulfil',
    })
    // Matching dependency types let the child reuse the parent's services.
    // Parent observers see child events at path ['fulfil']; child observers see path [].
    const fulfil = child(fulfilment, {
      description: 'Passes the order ID to the child wizard and waits for its tracking number.',
      context: ({ context }) => ({ orderId: context.orderId }),
    })
    const receipt = step({
      description: 'Returns the order ID and tracking number together.',
      needs: { fulfil },
      run: ({ context, needs }) => ({ orderId: context.orderId, tracking: needs.fulfil.tracking }),
    })
    return steps({ pay, fulfil, receipt }, { start: 'pay' })
  },
)
