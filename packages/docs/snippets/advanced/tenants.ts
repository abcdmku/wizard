import type { Run } from '@openwizard/core'
import {
  combineHTTP,
  createBearerScopeProvider,
  createHTTP,
  createKeyScopeProvider,
  createMemoryTenantStore,
  createTenants,
} from '@openwizard/http'
import { approval } from '../learn/wait' // the wizard from Wait for events and time

const store = createMemoryTenantStore()
const runs = new Map<string, Run<typeof approval>>()

/** Services call these routes with a key. */
const http = createHTTP(approval, {
  auth: createKeyScopeProvider({ store }),
  runs: {
    get: ({ tenantId, runId }) => runs.get(`${tenantId}/${runId}`),
    create: ({ tenantId, input }) => {
      const run = approval.create(input)
      runs.set(`${tenantId}/${run.id}`, run)
      return run
    },
  },
  access: { run: ['create', 'read'] },
})

/** Your staff calls these routes to decide who has a key. */
const tenants = createTenants({
  store,
  grants: [http],
  auth: createBearerScopeProvider({
    verify: (token) =>
      token === process.env.STAFF_TOKEN
        ? { tenantId: 'staff', principal: 'ada', scopes: ['tenants:read', 'tenants:write'] }
        : null,
  }),
})

export const api = combineHTTP([http, tenants])
