/** The management routes of `createTenants`, as functions, and what each state is called. */
import type { Tenant, TenantKeyView, TenantService, TenantStatus } from '@openwizard/http'
import type { Call } from '../connection'
import type { Tone } from '../parts'

export interface ServiceInput {
  readonly name: string
  readonly scopes: readonly string[]
}
export type NewKey = TenantKeyView & { readonly key: string }

export function tenantAPI(call: Call, base: string) {
  const at = (...parts: readonly string[]) => [base, ...parts.map(encodeURIComponent)].join('/')
  const service = ({ tenantId, id }: Pick<TenantService, 'tenantId' | 'id'>) =>
    [tenantId, 'services', id] as const
  return {
    tenants: (signal: AbortSignal) => call('GET', base, { signal }) as Promise<readonly Tenant[]>,
    createTenant: (body: Pick<Tenant, 'id' | 'name'>) =>
      call('POST', base, { body }) as Promise<Tenant>,
    updateTenant: (id: string, body: Partial<Pick<Tenant, 'name' | 'status'>>) =>
      call('PATCH', at(id), { body }) as Promise<Tenant>,
    services: (tenant: string, signal: AbortSignal) =>
      call('GET', at(tenant, 'services'), { signal }) as Promise<readonly TenantService[]>,
    createService: (tenant: string, body: ServiceInput) =>
      call('POST', at(tenant, 'services'), { body }) as Promise<TenantService>,
    updateService: (
      of: TenantService,
      body: Partial<ServiceInput & { readonly status: TenantStatus }>,
    ) => call('PATCH', at(...service(of)), { body }) as Promise<TenantService>,
    keys: (of: TenantService, signal?: AbortSignal) =>
      call('GET', at(...service(of), 'keys'), signal && { signal }) as Promise<
        readonly TenantKeyView[]
      >,
    createKey: (of: TenantService, expiresAt: number | undefined) =>
      call('POST', at(...service(of), 'keys'), {
        body: expiresAt === undefined ? {} : { expiresAt },
      }) as Promise<NewKey>,
    revokeKey: (of: TenantService, key: string) =>
      call('POST', at(...service(of), 'keys', key, 'revoke')) as Promise<TenantKeyView>,
  }
}
export type TenantClient = ReturnType<typeof tenantAPI>

export const TENANT_STATES = [
  ['active', 'Active'],
  ['suspended', 'Suspended'],
] as const satisfies readonly (readonly [TenantStatus, string])[]
export const TENANT_STATE: {
  readonly [S in TenantStatus]: { readonly tone: Tone; readonly children: string }
} = {
  active: { tone: 'done', children: 'Active' },
  suspended: { tone: 'waiting', children: 'Suspended' },
}

/** Whether a key still works, as far as the key itself goes. */
export function keyState(key: TenantKeyView): { readonly tone: Tone; readonly children: string } {
  if (key.revokedAt !== undefined) return { tone: 'failed', children: 'Revoked' }
  return key.expiresAt !== undefined && key.expiresAt <= Date.now()
    ? { tone: 'waiting', children: 'Expired' }
    : { tone: 'done', children: 'Active' }
}
