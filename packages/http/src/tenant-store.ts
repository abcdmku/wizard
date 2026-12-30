import type { Tenant, TenantKey, TenantService, TenantStore } from './tenant-types'

/** Tenants, services and keys in memory, for tests and local processes. @public */
export function createMemoryTenantStore(): TenantStore {
  const tenants = new Map<string, Tenant>()
  const services = new Map<string, TenantService>()
  const keys = new Map<string, TenantKey>()

  const serviceOf = (tenantId: string, serviceId: string) => {
    const service = services.get(serviceId)
    return service?.tenantId === tenantId ? service : undefined
  }
  const add = <T extends { readonly id: string }>(to: Map<string, T>, item: T) => {
    if (to.has(item.id)) throw new TypeError(`'${item.id}' already exists`)
    to.set(item.id, structuredClone(item))
  }

  return {
    createTenant(tenant) {
      if (tenants.has(tenant.id)) return false
      add(tenants, tenant)
      return true
    },
    getTenant: (tenantId) => structuredClone(tenants.get(tenantId)),
    listTenants: () => structuredClone([...tenants.values()]),
    updateTenant(tenantId, patch) {
      const tenant = tenants.get(tenantId)
      if (tenant === undefined) return undefined
      const next = { ...tenant, ...patch }
      tenants.set(tenantId, next)
      return structuredClone(next)
    },
    createService: (service) => add(services, service),
    getService: (tenantId, serviceId) => structuredClone(serviceOf(tenantId, serviceId)),
    listServices: (tenantId) =>
      structuredClone([...services.values()].filter((one) => one.tenantId === tenantId)),
    updateService(tenantId, serviceId, patch) {
      const service = serviceOf(tenantId, serviceId)
      if (service === undefined) return undefined
      const next = structuredClone({ ...service, ...patch })
      services.set(serviceId, next)
      return structuredClone(next)
    },
    createKey: (key) => add(keys, key),
    listKeys: (tenantId, serviceId) =>
      structuredClone(
        [...keys.values()].filter(
          (one) => one.tenantId === tenantId && one.serviceId === serviceId,
        ),
      ),
    revokeKey(tenantId, serviceId, keyId, revokedAt) {
      const key = keys.get(keyId)
      if (key?.tenantId !== tenantId || key.serviceId !== serviceId) return undefined
      const next = { revokedAt, ...key }
      keys.set(keyId, next)
      return structuredClone(next)
    },
    findKey(keyId) {
      const key = keys.get(keyId)
      const tenant = key && tenants.get(key.tenantId)
      const service = key && serviceOf(key.tenantId, key.serviceId)
      return key && tenant && service && structuredClone({ key, service, tenant })
    },
    touchKey(keyId, lastUsedAt) {
      const key = keys.get(keyId)
      if (key !== undefined) keys.set(keyId, { ...key, lastUsedAt })
    },
  }
}
