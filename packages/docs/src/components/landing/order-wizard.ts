/** The wizard behind the landing page. It runs in the browser with `@openwizard/core`. */
import { boundary, defineWizard } from '@openwizard/core'
import { z } from 'zod'
import type { FlowDemo } from '../map/flow-demo'

interface Services {
  stock: { reserve(orderId: string): Promise<{ shelf: string }> }
  bank: {
    charge(amount: number, options: { idempotencyKey: string }): Promise<{ receipt: string }>
  }
  carrier: { ship(orderId: string): Promise<{ parcel: string }> }
}

export const order = defineWizard(
  {
    name: 'order',
    context: z.object({ orderId: z.string(), amount: z.number() }),
    events: { 'order.approved': z.object({ by: z.string() }) },
    deps: boundary.trusted<Services>(),
  },
  ({ step, steps }) => {
    const reserve = step({
      run: ({ context, deps }) => deps.stock.reserve(context.orderId),
    })
    const charge = step({
      idempotencyKey: ({ context }) => `${context.orderId}:charge`,
      run: ({ context, deps, idempotencyKey }) =>
        deps.bank.charge(context.amount, { idempotencyKey }),
    })
    const approve = step({
      needs: { reserve, charge },
      waitFor: { 'order.approved': ({ payload }) => ({ done: payload.by }) },
      timeout: { after: '48h', next: 'refund' },
    })
    const ship = step({
      needs: { approve },
      run: ({ context, deps }) => deps.carrier.ship(context.orderId),
    })
    const refund = step({ run: () => 'refunded' })
    return steps({ reserve, charge, approve, ship, refund }, { start: ['reserve', 'charge'] })
  },
)

const later = <T>(value: T, ms: number): Promise<T> =>
  new Promise((resolve) => setTimeout(() => resolve(value), ms))

/**
 * A bank that takes the money at once and answers late, so stopping the process in between leaves
 * a charge behind. A second call with the same key returns the first receipt.
 */
function createBank(): Services['bank'] {
  const receipts = new Map<string, string>()
  return {
    charge(_amount, { idempotencyKey }) {
      const known = receipts.get(idempotencyKey)
      const receipt = known ?? `rcpt_${receipts.size + 1}`
      receipts.set(idempotencyKey, receipt)
      return later({ receipt }, known ? 700 : 7000)
    },
  }
}

export const createServices = (): Services => ({
  stock: { reserve: () => later({ shelf: 'B4' }, 1400) },
  bank: createBank(),
  carrier: { ship: () => later({ parcel: 'PX-381' }, 1100) },
})

export const orderDemo: FlowDemo = {
  wizard: order,
  context: { orderId: 'order-1042', amount: 129.5 },
  deps: createServices,
  events: { 'order.approved': { by: 'dana' } },
  eventLabels: { 'order.approved': 'Approve' },
}
