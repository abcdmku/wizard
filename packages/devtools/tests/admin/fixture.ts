/** An orders API with a run API, a signed receiver and outgoing webhooks, served in-process. */
import { defineWizard } from '@openwizard/core'
import {
  combineHTTP,
  createBearerScopeProvider,
  createHTTP,
  createMemoryWebhookStore,
  createWebhookSubscriptions,
} from '@openwizard/http'
import { z } from 'zod'

const order = defineWizard(
  {
    name: 'orders',
    context: z.object({ sku: z.string().describe('What was ordered') }),
    events: { 'payment.captured': z.object({ amount: z.number() }) },
  },
  ({ step, steps }) => {
    const pay = step({ waitFor: { 'payment.captured': () => ({ done: true }) } })
    return steps({ pay, ship: step({ needs: { pay }, run: () => 'shipped' }) })
  },
)

export const ALL = [
  'orders:read',
  'orders:create',
  'orders:command',
  'orders:webhooks:read',
  'orders:webhooks:write',
]
const events = {
  'order.shipped': z.object({ orderId: z.string(), parcel: z.object({ weight: z.number() }) }),
  'order.failed': z.object({ orderId: z.string(), reason: z.string() }),
}

export function makeAPI() {
  const auth = createBearerScopeProvider<string>({
    verify: (token) => ({
      tenantId: 'acme',
      principal: token,
      scopes: token === 'reader' ? ['orders:webhooks:read'] : ALL,
    }),
  })
  const secrets = ['first', 'second', 'third']
  let answer = 204
  let time = Date.parse('2026-08-19T12:00:00.000Z')
  let ids = 0
  const subscriptions = createWebhookSubscriptions({
    id: 'orders',
    events,
    auth,
    store: createMemoryWebhookStore(),
    delivery: { fetch: async () => new Response(null, { status: answer }), maxAttempts: 1 },
    identifiers: {
      subscription: () => `sub-${++ids}`,
      delivery: () => `delivery-${++ids}`,
      secret: () => `whsec_${btoa(`${secrets.shift()} secret with enough entropy`)}`,
    },
    clock: () => new Date(time++),
  })
  const http = createHTTP(order, {
    auth,
    runs: { get: () => undefined, create: ({ input }) => order.create(input) },
    access: { run: ['create', 'read', 'cancel'], steps: {}, events: ['payment.captured'] },
    receive: {
      events: ['payment.captured'],
      secret: `whsec_${btoa('receiver secret with enough entropy')}`,
      resolve: () => undefined,
    },
  })
  const app = combineHTTP([http, subscriptions])
  const requests: string[] = []
  return {
    document: app.openAPI({ title: 'Orders API', version: '1' }),
    requests,
    fetch: (request: Request) => {
      requests.push(`${request.method} ${new URL(request.url).pathname}`)
      return app.fetch(request)
    },
    /** Subscribers answer with this status from now on. */
    answerWith: (status: number) => {
      answer = status
    },
    publish: async (type: keyof typeof events, data: unknown) => {
      await subscriptions.publish({ tenantId: 'acme', type, data } as never)
      await subscriptions.work()
    },
    subscribe: (endpoint: string, names: readonly string[] = ['order.shipped']) =>
      app.fetch(
        new Request('https://api.test/subscriptions/orders', {
          method: 'POST',
          headers: { authorization: 'Bearer admin', 'content-type': 'application/json' },
          body: JSON.stringify({ endpoint, events: names }),
        }),
      ),
  }
}

export const admin = { authorization: 'Bearer admin' }
export const reader = { authorization: 'Bearer reader' }
