import { authorizeRequest } from './auth'
import type { AnyHTTPResource } from './http'
import { failure, json, readJson } from './http-response'
import { parametersOf } from './router'
import {
  keyInput,
  serviceInput,
  servicePatch,
  TenantInputError,
  tenantInput,
  tenantPatch,
} from './tenant-body'
import { issueKey } from './tenant-key'
import { tenantOperation } from './tenant-openapi'
import type {
  TenantFailureContext,
  TenantKey,
  TenantKeyView,
  TenantOperation,
  TenantService,
  TenantsOptions,
} from './tenant-types'

/** Everything the management routes need, resolved once by `createTenants`. */
export interface TenantAPI<P> extends Pick<TenantsOptions<P>, 'store' | 'auth'> {
  readonly authorize: TenantsOptions<P>['authorize'] | undefined
  readonly onError: TenantsOptions<P>['onError'] | undefined
  readonly basePath: string
  readonly scopes: { readonly read: readonly string[]; readonly write: readonly string[] }
  readonly grantable: readonly string[]
  readonly maxBodyBytes: number
  readonly now: () => number
}

/** One management route: its SDK method name, operation, method and path below the base. */
export interface TenantRoute {
  readonly name: string
  readonly operation: TenantOperation
  readonly method: AnyHTTPResource['method']
  readonly suffix: string
}

const SERVICE = '/:tenantId/services/:serviceId'
const ROUTES = [
  ['list', 'tenant:list', 'GET', ''],
  ['create', 'tenant:create', 'POST', ''],
  ['get', 'tenant:read', 'GET', '/:tenantId'],
  ['update', 'tenant:update', 'PATCH', '/:tenantId'],
  ['listServices', 'service:list', 'GET', '/:tenantId/services'],
  ['createService', 'service:create', 'POST', '/:tenantId/services'],
  ['getService', 'service:read', 'GET', SERVICE],
  ['updateService', 'service:update', 'PATCH', SERVICE],
  ['listKeys', 'key:list', 'GET', `${SERVICE}/keys`],
  ['createKey', 'key:create', 'POST', `${SERVICE}/keys`],
  ['revokeKey', 'key:revoke', 'POST', `${SERVICE}/keys/:keyId/revoke`],
] as const satisfies readonly (readonly [
  string,
  TenantOperation,
  AnyHTTPResource['method'],
  string,
])[]

export function createTenantResources<P>(api: TenantAPI<P>): readonly AnyHTTPResource[] {
  return ROUTES.map(([name, operation, method, suffix]) => {
    const resource: AnyHTTPResource = {
      id: `tenants:${name}`,
      method,
      path: `${api.basePath}${suffix}`,
      openAPI: tenantOperation(api, { name, operation, method, suffix }),
      handle: (request) => handle(api, operation, request, parametersOf(resource, request) ?? {}),
    }
    return resource
  })
}

export const isRead = (operation: TenantOperation): boolean =>
  operation.endsWith(':list') || operation.endsWith(':read')

interface RouteParameters {
  readonly tenantId?: string
  readonly serviceId?: string
  readonly keyId?: string
}

async function handle<P>(
  api: TenantAPI<P>,
  operation: TenantOperation,
  request: Request,
  parameters: RouteParameters,
): Promise<Response> {
  const requiredScopes = isRead(operation) ? api.scopes.read : api.scopes.write
  const { authorize } = api
  try {
    const identity = await authorizeRequest(
      api.auth,
      request,
      requiredScopes,
      authorize === undefined
        ? undefined
        : (identity) => authorize({ request, identity, requiredScopes, operation, ...parameters }),
    )
    if (identity instanceof Response) return identity
    let body: unknown
    if (METHODS_WITH_BODY.has(operation)) {
      const input = await readJson(request, api.maxBodyBytes)
      if (input instanceof Response) return input
      body = input.value
    }
    const { tenantId = '', serviceId = '', keyId = '' } = parameters
    return await HANDLERS[operation](api, { body, tenantId, serviceId, keyId })
  } catch (error) {
    if (error instanceof TenantInputError) return failure(400, error.code, error.message)
    const { keyId: _keyId, ...where } = parameters
    const context: TenantFailureContext = { operation, request, ...where }
    try {
      await api.onError?.(error, context)
    } catch {
      // An observer cannot replace the stable response.
    }
    return failure(500, 'INTERNAL_ERROR', 'the tenant request failed')
  }
}

const METHODS_WITH_BODY: ReadonlySet<TenantOperation> = new Set([
  'tenant:create',
  'tenant:update',
  'service:create',
  'service:update',
  'key:create',
])

type Handler = (
  api: Omit<TenantAPI<never>, 'auth' | 'authorize'>,
  input: { readonly body: unknown } & Required<RouteParameters>,
) => Promise<Response>

const HANDLERS: { readonly [K in TenantOperation]: Handler } = {
  async 'tenant:list'({ store }) {
    return ok(await store.listTenants())
  },
  async 'tenant:create'({ store, now }, { body }) {
    const { id = crypto.randomUUID(), name } = tenantInput(body)
    const at = now()
    const tenant = { id, name, status: 'active', createdAt: at, updatedAt: at } as const
    return (await store.createTenant(tenant))
      ? ok(tenant, 201)
      : failure(409, 'TENANT_EXISTS', `there is already a tenant with the id '${id}'`)
  },
  async 'tenant:read'({ store }, { tenantId }) {
    return found(await store.getTenant(tenantId))
  },
  async 'tenant:update'({ store, now }, { body, tenantId }) {
    return found(await store.updateTenant(tenantId, { ...tenantPatch(body), updatedAt: now() }))
  },
  async 'service:list'({ store }, { tenantId }) {
    if ((await store.getTenant(tenantId)) === undefined) return notFound()
    return ok(await store.listServices(tenantId))
  },
  async 'service:create'({ store, now, grantable }, { body, tenantId }) {
    const input = serviceInput(body, grantable)
    if ((await store.getTenant(tenantId)) === undefined) return notFound()
    const at = now()
    const service: TenantService = {
      id: crypto.randomUUID(),
      tenantId,
      ...input,
      status: 'active',
      createdAt: at,
      updatedAt: at,
    }
    await store.createService(service)
    return ok(service, 201)
  },
  async 'service:read'({ store }, { tenantId, serviceId }) {
    return found(await store.getService(tenantId, serviceId))
  },
  async 'service:update'({ store, now, grantable }, { body, tenantId, serviceId }) {
    const patch = { ...servicePatch(body, grantable), updatedAt: now() }
    return found(await store.updateService(tenantId, serviceId, patch))
  },
  async 'key:list'({ store }, { tenantId, serviceId }) {
    if ((await store.getService(tenantId, serviceId)) === undefined) return notFound()
    return ok((await store.listKeys(tenantId, serviceId)).map(viewOf))
  },
  async 'key:create'({ store, now }, { body, tenantId, serviceId }) {
    const createdAt = now()
    const input = keyInput(body, createdAt)
    if ((await store.getService(tenantId, serviceId)) === undefined) return notFound()
    const { key, stored } = await issueKey({ tenantId, serviceId, createdAt, ...input })
    await store.createKey(stored)
    return ok({ ...viewOf(stored), key }, 201)
  },
  async 'key:revoke'({ store, now }, { tenantId, serviceId, keyId }) {
    const key = await store.revokeKey(tenantId, serviceId, keyId, now())
    return key === undefined ? notFound() : ok(viewOf(key))
  },
}

const ok = (data: unknown, status = 200): Response => json(status, { ok: true, data })
const found = (data: object | undefined): Response => (data === undefined ? notFound() : ok(data))
const notFound = (): Response =>
  failure(404, 'NOT_FOUND', 'the tenant, service or key was not found')

function viewOf({ hash: _hash, ...view }: TenantKey): TenantKeyView {
  return view
}
