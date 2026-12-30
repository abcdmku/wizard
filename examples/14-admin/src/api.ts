/** The API the page manages. It runs in the browser here, so the example needs no server. */
import type { Run } from '@openwizard/core'
import {
  combineHTTP,
  createBearerScopeProvider,
  createHTTP,
  createKeyScopeProvider,
  createMemoryTenantStore,
  createMemoryWebhookStore,
  createTenants,
  createWebhookSubscriptions,
} from '@openwizard/http'
import { z } from 'zod'
import { fulfilment } from './fulfilment'

/** What each person may do. A real `verify` reads this from the token of the sign-in. */
export const SCOPES = {
  admin: [
    'orders:read',
    'orders:create',
    'orders:command',
    'orders:webhooks:read',
    'orders:webhooks:write',
    'tenants:read',
    'tenants:write',
  ],
  support: ['orders:read', 'orders:webhooks:read', 'tenants:read'],
} as const
export type Role = keyof typeof SCOPES
const isRole = (token: string): token is Role => Object.hasOwn(SCOPES, token)

const signIn = (token: string) =>
  isRole(token) ? { tenantId: 'acme', principal: token, scopes: SCOPES[token] } : null

/** People sign in with a token, and services with a key that `tenants` issued. */
const store = createMemoryTenantStore()
const auth = createKeyScopeProvider<Role>({ store, verify: signIn })

const runs = new Map<string, Run<typeof fulfilment>>()
const orders = createHTTP(fulfilment, {
  auth,
  runs: {
    // A key of one tenant never finds the order of another, even with its id.
    get: ({ tenantId, runId }) => runs.get(`${tenantId}/${runId}`),
    create: ({ tenantId, input }) => {
      const run = fulfilment.create(input)
      runs.set(`${tenantId}/${run.id}`, run)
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
    // The provider sends back the tenant and the order that the charge was made for.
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

/** Only people reach these routes, so a service cannot give itself another scope. */
const tenants = createTenants({
  store,
  auth: createBearerScopeProvider<Role>({ verify: signIn }),
  grants: [orders, subscriptions],
})

export const api = combineHTTP([orders, subscriptions, tenants])
export const document = api.openAPI({ title: 'Orders API', version: '1.0.0' })

async function call(method: string, path: string, body: unknown, token = 'admin') {
  const response = await api.fetch(
    new Request(`https://orders.example.com${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  )
  return (await response.json()).data
}

/** Tenants, subscribers and a few deliveries, so the first screen has something to show. */
export async function seed(): Promise<void> {
  await call('POST', '/tenants', { id: 'acme', name: 'Acme' })
  const shop = await call('POST', '/tenants/acme/services', {
    name: 'Web shop',
    scopes: ['orders:create', 'orders:read'],
  })
  const { key } = await call('POST', `/tenants/acme/services/${shop.id}/keys`, {
    expiresAt: Date.now() + 90 * 86_400_000,
  })
  await call('POST', '/api/orders', { sku: 'lamp', quantity: 1 }, key)
  await call('POST', '/tenants/acme/services', {
    name: 'Warehouse',
    scopes: ['orders:read', 'orders:webhooks:read', 'orders:webhooks:write'],
  })
  await call('POST', '/tenants', { id: 'globex', name: 'Globex' })
  await call('PATCH', '/tenants/globex', { status: 'suspended' })

  const subscribe = (endpoint: string, events: readonly string[], description: string) =>
    call('POST', '/subscriptions/orders', { endpoint, events, description })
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
