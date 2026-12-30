/**
 * A flow with everything that makes a run hard to read: work side by side, retries, a branch, a
 * wait with a deadline, and a child wizard that packs several parcels at once.
 */
import { boundary, defineWizard, type Run, type Scheduler } from '@openwizard/core'
import { z } from 'zod'

export interface OrderDeps {
  stock: { reserve(sku: string): Promise<{ sku: string; shelf: string }> }
  bank: { charge(card: string, amount: number): Promise<{ receipt: string; card: string }> }
  packing: {
    pick(sku: string): Promise<{ sku: string }>
    printLabel(orderId: string): Promise<{ tracking: string }>
  }
  mail: { send(to: string): Promise<{ sentTo: string }> }
}

const packing = defineWizard(
  {
    name: 'packing',
    description: 'Picks the items, prints a label and closes the parcel.',
    context: z.object({ orderId: z.string(), items: z.array(z.string()) }),
    deps: boundary.trusted<Pick<OrderDeps, 'packing'>>(),
  },
  ({ step, steps }) => {
    const pick = step({
      description: 'Picks every item from its shelf, two at a time.',
      each: ({ context }) => context.items,
      concurrency: 2,
      run: ({ item, deps }) => deps.packing.pick(item),
    })
    const label = step({
      description: 'Prints the shipping label. The printer often jams on the first try.',
      run: ({ context, deps }) => deps.packing.printLabel(context.orderId),
      retry: { retries: 2, backoff: 900 },
    })
    const close = step({
      description: 'Closes the parcel once the items and the label are there.',
      needs: { pick, label },
      run: ({ needs }) => ({ items: needs.pick.length, tracking: needs.label.tracking }),
    })
    return steps({ pick, label, close }, { start: ['pick', 'label'] })
  },
)

const order = defineWizard(
  {
    name: 'order',
    description: 'Charges and packs an order. A large one waits for a person to review it.',
    context: z.object({
      orderId: z.string(),
      email: z.string(),
      card: z.string(),
      amount: z.number(),
      items: z.array(z.string()),
    }),
    events: { 'order.reviewed': z.object({ by: z.string() }) },
    deps: boundary.trusted<OrderDeps>(),
  },
  ({ step, child, steps }) => {
    const reserve = step({
      description: 'Reserves the first item, so it cannot be sold twice.',
      run: ({ context, deps }) => deps.stock.reserve(context.items[0] ?? ''),
    })
    const charge = step({
      description: 'Takes the payment. The bank is slow and drops the first call.',
      run: ({ context, deps }) => deps.bank.charge(context.card, context.amount),
      retry: { retries: 2, backoff: 1_200 },
    })
    const route = step({
      description: 'Sends orders of 500 or more to a person.',
      needs: { reserve, charge },
      targets: ['review', 'pack'],
      next: ({ context }) => (context.amount >= 500 ? 'review' : 'pack'),
    })
    const review = step({
      description: 'Waits five minutes for someone to approve the order.',
      waitFor: { 'order.reviewed': ({ payload }) => ({ done: payload }) },
      timeout: { after: '5m', next: 'refund' },
      next: 'pack',
    })
    const pack = child(packing, {
      description: 'Packs the parcel in a wizard of its own.',
      context: ({ context }) => ({ orderId: context.orderId, items: context.items }),
    })
    const confirm = step({
      description: 'Mails the tracking number to the customer.',
      needs: { pack },
      run: ({ context, deps }) => deps.mail.send(context.email),
    })
    const finish = step({
      description: 'Returns what the shop shows on the order page.',
      needs: { pack, confirm },
      run: ({ needs }) => ({ tracking: needs.pack.tracking, mailed: needs.confirm.sentTo }),
    })
    const refund = step({
      description: 'Returns the money when nobody reviewed the order in time.',
      run: ({ context }) => ({ refunded: context.amount }),
    })
    return steps(
      { reserve, charge, route, review, pack, confirm, finish, refund },
      { start: ['reserve', 'charge'] },
    )
  },
)

export const orderContext = {
  orderId: 'order-1042',
  email: 'ada@example.com',
  card: '4242 4242 4242 4242',
  amount: 820,
  items: ['lamp', 'desk', 'chair'],
}

export type OrderRun = Run<typeof order>

export function createOrderRun(deps: OrderDeps, scheduler?: Scheduler): OrderRun {
  return order.create(orderContext, { deps, logSize: 1_000, ...(scheduler && { scheduler }) })
}

/** Which service is down right now. The page flips it. */
export interface OrderFaults {
  isPrinterDown: boolean
}

/** Fake services that take real time. The bank and the printer fail their first call. */
export function makeOrderDeps(
  speed = 1,
  faults: OrderFaults = { isPrinterDown: false },
): OrderDeps {
  const after = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms * speed))
  let charges = 0
  let labels = 0
  return {
    stock: {
      reserve: async (sku) => {
        await after(700)
        return { sku, shelf: 'B-12' }
      },
    },
    bank: {
      charge: async (card) => {
        await after(1_100)
        if (++charges === 1) throw new Error('the bank did not answer')
        return { receipt: 'r-77', card }
      },
    },
    packing: {
      pick: async (sku) => {
        await after(900)
        return { sku }
      },
      printLabel: async (orderId) => {
        await after(600)
        if (faults.isPrinterDown) throw new Error('the label printer is offline')
        if (++labels === 1) throw new Error('the label printer jammed')
        return { tracking: `TRACK-${orderId}` }
      },
    },
    mail: {
      send: async (sentTo) => {
        await after(800)
        return { sentTo }
      },
    },
  }
}
