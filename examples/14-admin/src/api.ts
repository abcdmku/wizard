/** The API the page manages. It runs in the browser here, so the example needs no server. */
import type { Run } from '@openwizard/core'
import {
  combineHTTP,
  createBearerScopeProvider,
  createHTTP,
  createMemoryWebhookStore,
  createWebhookSubscriptions,
} from '@openwizard/http'
import { z } from 'zod'
import { fulfilment } from './fulfilment'

/** What each demo token may do. A real `verify` reads this from the token. */
export const SCOPES = {
  admin: [
    'orders:read',
    'orders:create',
    'orders:command',
    'orders:webhooks:read',
    'orders:webhooks:write',
  ],
  support: ['orders:read', 'orders:webhooks:read'],
} as const
export type Role = keyof typeof SCOPES
const isRole = (token: string): token is Role => Object.hasOwn(SCOPES, token)

const auth = createBearerScopeProvider<Role>({
  verify: (token) =>
    isRole(token) ? { tenantId: 'acme', principal: token, scopes: SCOPES[token] } : null,
})

const runs = new Map<string, Run<typeof fulfilment>>()
const orders = createHTTP(fulfilment, {
  auth,
  runs: {
    get: ({ runId }) => runs.get(runId),
    create: ({ input }) => {
      const run = fulfilment.create(input)
      runs.set(run.id, run)
      return run
    },
  },
  access: {
    context: ['sku', 'quantity'],
    run: ['create', 'read', 'cancel'],
    steps: { payment: ['read'], ship: ['read', 'output'] },
    events: ['payment.captured'],
  },
  receive: {
    events: ['payment.captured'],
    secret: `whsec_${btoa('the payment provider signs with this')}`,
    resolve: ({ envelope }) => runs.get(envelope.subject ?? ''),
  },
})

const subscriptions = createWebhookSubscriptions({
  id: 'orders',
  auth,
  store: createMemoryWebhookStore(),
  events: {
    'order.created': z.object({ orderId: z.string(), sku: z.string() }),
    'order.shipped': z.object({ orderId: z.string(), carrier: z.string() }),
    'order.cancelled': z.object({ orderId: z.string(), reason: z.string() }),
  },
  delivery: {
    // Stands in for the network: the endpoint with `down` in its address refuses everything.
    fetch: async (input) =>
      new Response(null, { status: String(input).includes('down') ? 503 : 204 }),
    maxAttempts: 1,
  },
})

export const api = combineHTTP([orders, subscriptions])
export const document = api.openAPI({ title: 'Orders API', version: '1.0.0' })

/** Two subscribers and a few deliveries, so the first screen has something to show. */
export async function seed(): Promise<void> {
  const subscribe = (endpoint: string, events: readonly string[], description: string) =>
    api.fetch(
      new Request('https://orders.example.com/subscriptions/orders', {
        method: 'POST',
        headers: { authorization: 'Bearer admin', 'content-type': 'application/json' },
        body: JSON.stringify({ endpoint, events, description }),
      }),
    )
  await subscribe('https://warehouse.example.com/hooks/orders', ['order.created'], 'Warehouse')
  await subscribe('https://down.example.com/hooks', ['order.shipped', 'order.cancelled'], 'Mailer')
  await publishShipped('1042')
  await subscriptions.publish({
    tenantId: 'acme',
    type: 'order.created',
    data: { orderId: '1043', sku: 'lamp' },
  })
  await subscriptions.work()
}

export async function publishShipped(orderId: string): Promise<void> {
  await subscriptions.publish({
    tenantId: 'acme',
    type: 'order.shipped',
    data: { orderId, carrier: 'Parcel Co' },
  })
  await subscriptions.work()
}
