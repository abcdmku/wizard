import { boundary, defineWizard } from '@openwizard/core'
import { z } from 'zod'

/** Order facts known when the run is created. */
const OrderContext = z.object({
  orderId: z.string().min(1),
  lines: z
    .array(z.object({ sku: z.string().min(1), quantity: z.number().int().positive() }))
    .min(1),
  total: z.number().positive(),
})

export type OrderContext = z.infer<typeof OrderContext>
export type OrderLine = OrderContext['lines'][number]

/** The host supplies these services when it calls orderWorkflow.create(input, { deps }). */
export interface Deps {
  inventory: {
    reserve(
      orderId: string,
      lines: readonly OrderLine[],
      options: { readonly idempotencyKey: string },
    ): Promise<{ reservationId: string }>
    release(reservationId: string, options: { readonly idempotencyKey: string }): Promise<void>
  }
  payments: {
    charge(
      orderId: string,
      amount: number,
      options: { readonly idempotencyKey: string },
    ): Promise<{ paymentId: string }>
    refund(paymentId: string, options: { readonly idempotencyKey: string }): Promise<void>
  }
  fulfilment: {
    request(
      orderId: string,
      options: { readonly idempotencyKey: string },
    ): Promise<{ requestId: string }>
  }
}

/** JSON-safe charge failure data retained alongside the original error message. */
export type ChargeFailure = {
  code: 'PAYMENT_UNAVAILABLE' | 'DECLINED'
  attempt: number
}

export const orderWorkflow = defineWizard(
  {
    name: 'order-workflow',
    description:
      'Reserves stock, charges the customer, requests shipment and waits for the carrier webhook.',
    version: 1,
    context: OrderContext,
    deps: boundary.trusted<Deps>(),
    events: {
      // Untrusted webhook payloads are parsed before the wait handler sees them.
      'shipment.ready': z.object({
        orderId: z.string(),
        shipmentId: z.string(),
        trackingUrl: z.url(),
      }),
    },
    correlate: { 'shipment.ready': (payload) => payload.orderId },
    onFailure: 'compensate',
  },
  ({ step, steps }) => {
    const reserve = step({
      description:
        'Reserves each line item and releases the stock if payment or shipment setup fails.',
      run: ({ context, deps, idempotencyKey }) =>
        deps.inventory.reserve(context.orderId, context.lines, { idempotencyKey }),
      idempotencyKey: ({ context }) => `order:${context.orderId}:inventory-reserve`,
      compensate: ({ context, deps, output }) =>
        deps.inventory.release(output.reservationId, {
          idempotencyKey: `order:${context.orderId}:inventory-release`,
        }),
      next: 'charge',
    })
    const charge = step({
      description:
        'Charges the total, retrying only on timeouts or outages. Refunds the payment if the shipment request fails.',
      run: ({ context, deps, idempotencyKey }) =>
        deps.payments.charge(context.orderId, context.total, { idempotencyKey }),
      mapError: (error, { attempt }): ChargeFailure => ({
        code:
          error instanceof Error && /unavailable|timeout/i.test(error.message)
            ? 'PAYMENT_UNAVAILABLE'
            : 'DECLINED',
        attempt,
      }),
      // Retry deadlines and the mapped error survive a restart. A declined payment is final.
      retry: {
        retries: 3,
        backoff: 'exponential',
        when: (error) => error.code === 'PAYMENT_UNAVAILABLE',
      },
      idempotencyKey: ({ context }) => `order:${context.orderId}:payment-charge`,
      compensate: ({ context, deps, output }) =>
        deps.payments.refund(output.paymentId, {
          idempotencyKey: `order:${context.orderId}:payment-refund`,
        }),
      next: 'requestShipment',
    })
    const requestShipment = step({
      description:
        'Sends the order ID to fulfilment with a key that stays the same after a restart.',
      run: ({ context, deps, idempotencyKey }) =>
        deps.fulfilment.request(context.orderId, { idempotencyKey }),
      idempotencyKey: ({ context }) => `order:${context.orderId}:fulfilment-request`,
      next: 'awaitShipment',
    })
    const awaitShipment = step({
      description: 'Waits for the carrier to send the shipment ID and tracking URL for this order.',
      waitFor: { 'shipment.ready': ({ payload }) => ({ done: payload }) },
      // A missing webhook leaves a paid order pending instead of refunding it automatically.
      timeout: { after: '24h', next: 'shipmentPending' },
    })
    // A timed-out wait is skipped, and so is this step, which needs the shipment.
    const shipped = step({
      description: 'Returns a shipping confirmation with the tracking link.',
      needs: { shipment: awaitShipment },
      run: ({ context, needs }) => {
        const { shipmentId, trackingUrl } = needs.shipment
        return `order ${context.orderId} shipped (${shipmentId}; ${trackingUrl})`
      },
    })
    const shipmentPending = step({
      description:
        'After 24 hours without a webhook, reports the paid order as pending and keeps the charge.',
      run: ({ context }) => `order ${context.orderId} paid; shipment is still pending`,
    })
    return steps(
      { reserve, charge, requestShipment, awaitShipment, shipped, shipmentPending },
      { start: 'reserve' },
    )
  },
)
