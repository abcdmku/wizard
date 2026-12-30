import {
  combineHTTP,
  createBearerScopeProvider,
  createMemoryWebhookStore,
  createWebhookSubscriptions,
} from '@openwizard/http'
import { z } from 'zod'
import { http } from '../advanced/http' // the approval API from HTTP API and webhooks

const subscriptions = createWebhookSubscriptions({
  id: 'approval',
  events: { 'approval.finished': z.object({ runId: z.string(), decision: z.string() }) },
  store: createMemoryWebhookStore(),
  auth: createBearerScopeProvider({
    verify: (token) =>
      token === process.env.ADMIN_TOKEN
        ? {
            tenantId: 'acme',
            principal: 'admin',
            scopes: ['approval:webhooks:read', 'approval:webhooks:write'],
          }
        : null,
  }),
})

const api = combineHTTP([http, subscriptions])
const document = api.openAPI({ title: 'Approvals', version: '1.0.0' })

export function serve(request: Request): Response | Promise<Response> {
  const { pathname } = new URL(request.url)
  return pathname === '/openapi.json' ? Response.json(document) : api.fetch(request)
}
