import { validateProvider, validateScopes } from './auth'
import { requirePositiveInteger } from './http-response'
import { normalizePrefix } from './naming'
import { tenantComponents } from './tenant-openapi'
import { createTenantResources, type TenantAPI } from './tenant-routes'
import type { Tenants, TenantsOptions } from './tenant-types'

/**
 * Routes to onboard the systems that call your API: create a tenant, add a service with the
 * scopes it needs, and issue its key. `createKeyScopeProvider` with the same store signs the
 * services in. A service can only be given scopes that the routes in `grants` require, and never
 * the scopes of these routes.
 * @public
 */
export function createTenants<P>(options: TenantsOptions<P>): Tenants {
  validateProvider(options.auth)
  requirePositiveInteger(options.maxBodyBytes, 'maxBodyBytes')
  const scopes = {
    read: validateScopes(options.scopes?.read ?? ['tenants:read'], 'scopes.read'),
    write: validateScopes(options.scopes?.write ?? ['tenants:write'], 'scopes.write'),
  }
  const required = options.grants.flatMap(({ resources }) =>
    resources.flatMap(({ openAPI }) => {
      const listed = openAPI?.['x-required-scopes']
      return Array.isArray(listed) ? listed.filter((scope) => typeof scope === 'string') : []
    }),
  )
  const grantable = [...new Set(required)].sort()
  if (grantable.length === 0) throw new TypeError('the routes in grants require no scope')
  const own = grantable.find((scope) => [...scopes.read, ...scopes.write].includes(scope))
  if (own !== undefined) {
    throw new TypeError(`a service with the scope '${own}' could manage every tenant`)
  }
  const api: TenantAPI<P> = {
    store: options.store,
    auth: options.auth,
    authorize: options.authorize,
    onError: options.onError,
    basePath: normalizePrefix(options.path ?? '/tenants', 'path'),
    scopes,
    grantable,
    maxBodyBytes: options.maxBodyBytes ?? 65_536,
    now: () => (options.clock ?? (() => new Date()))().getTime(),
  }
  return Object.freeze({
    grantable,
    resources: createTenantResources(api),
    openAPIComponents: tenantComponents(api),
  })
}
