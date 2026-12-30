import type { APIMaybePromise, ScopeIdentity, ScopeProvider } from './auth'
import type { HTTPSource } from './http'

/** `suspended` closes every key below it, until it is `active` again. @public */
export type TenantStatus = 'active' | 'suspended'

/** One customer, team or partner. Its id is the `tenantId` your `runs.get` receives. @public */
export interface Tenant {
  readonly id: string
  readonly name: string
  readonly status: TenantStatus
  readonly createdAt: number
  readonly updatedAt: number
}

/** One system of a tenant that calls the API, and the scopes each of its keys has. @public */
export interface TenantService {
  readonly id: string
  readonly tenantId: string
  readonly name: string
  readonly scopes: readonly string[]
  readonly status: TenantStatus
  readonly createdAt: number
  readonly updatedAt: number
}

/** Stored key of a service. The key itself is never stored, only its SHA-256 hash. @public */
export interface TenantKey {
  readonly id: string
  readonly tenantId: string
  readonly serviceId: string
  /** Hex SHA-256 of the whole key. */
  readonly hash: string
  /** Its last four characters, so a person can tell two keys apart. */
  readonly hint: string
  readonly createdAt: number
  readonly expiresAt?: number
  /** Written at most once a minute. */
  readonly lastUsedAt?: number
  readonly revokedAt?: number
}

/** Key data safe to return through the management API. @public */
export type TenantKeyView = Omit<TenantKey, 'hash'>

/** Mutable fields of a stored tenant. @public */
export interface TenantPatch {
  readonly name?: string
  readonly status?: TenantStatus
  readonly updatedAt: number
}

/** Mutable fields of a stored service. @public */
export interface TenantServicePatch extends TenantPatch {
  readonly scopes?: readonly string[]
}

/** A key with the service and the tenant it belongs to. @public */
export interface TenantKeyOwner {
  readonly key: TenantKey
  readonly service: TenantService
  readonly tenant: Tenant
}

/** Storage contract for tenants, their services and the keys of each service. @public */
export interface TenantStore {
  /** `false` when the id is taken. Check and write in one atomic operation. */
  createTenant(tenant: Tenant): APIMaybePromise<boolean>
  getTenant(tenantId: string): APIMaybePromise<Tenant | undefined>
  listTenants(): APIMaybePromise<readonly Tenant[]>
  updateTenant(tenantId: string, patch: TenantPatch): APIMaybePromise<Tenant | undefined>
  createService(service: TenantService): APIMaybePromise<void>
  getService(tenantId: string, serviceId: string): APIMaybePromise<TenantService | undefined>
  listServices(tenantId: string): APIMaybePromise<readonly TenantService[]>
  updateService(
    tenantId: string,
    serviceId: string,
    patch: TenantServicePatch,
  ): APIMaybePromise<TenantService | undefined>
  createKey(key: TenantKey): APIMaybePromise<void>
  listKeys(tenantId: string, serviceId: string): APIMaybePromise<readonly TenantKey[]>
  /** Keeps the first `revokedAt` when the key is already revoked. */
  revokeKey(
    tenantId: string,
    serviceId: string,
    keyId: string,
    revokedAt: number,
  ): APIMaybePromise<TenantKey | undefined>
  /** Read for every request that carries a key. */
  findKey(keyId: string): APIMaybePromise<TenantKeyOwner | undefined>
  /** Set `lastUsedAt`. */
  touchKey(keyId: string, lastUsedAt: number): APIMaybePromise<void>
}

/** Operation of the tenant management API passed to authorization callbacks. @public */
export type TenantOperation =
  | 'key:create'
  | 'key:list'
  | 'key:revoke'
  | 'service:create'
  | 'service:list'
  | 'service:read'
  | 'service:update'
  | 'tenant:create'
  | 'tenant:list'
  | 'tenant:read'
  | 'tenant:update'

/** Context passed to the authorization callback of `createTenants`. @public */
export interface TenantAuthorizationContext<P> {
  readonly request: Request
  /** The person who manages tenants, with their own `tenantId`. */
  readonly identity: ScopeIdentity<P>
  readonly requiredScopes: readonly string[]
  readonly operation: TenantOperation
  /** The tenant they want to read or change. Absent for a list and a create. */
  readonly tenantId?: string
  readonly serviceId?: string
  readonly keyId?: string
}

/** Scope overrides for the tenant management API. @public */
export interface TenantScopes {
  /** Defaults to `tenants:read`. */
  readonly read?: readonly string[]
  /** Defaults to `tenants:write`. */
  readonly write?: readonly string[]
}

/** Context of an unexpected failure of the tenant management API. @public */
export interface TenantFailureContext {
  readonly operation: TenantOperation
  readonly request: Request
  readonly tenantId?: string
  readonly serviceId?: string
}

/** Options of `createTenants`. @public */
export interface TenantsOptions<P> {
  readonly store: TenantStore
  /**
   * Signs in the people who manage tenants. Keep it apart from the provider of your other routes,
   * because whoever has the write scope can create a key for any tenant.
   */
  readonly auth: Pick<ScopeProvider<P>, 'authenticate' | 'documentation'>
  /** The routes a service may call. The scopes they require are the ones a service can be given. */
  readonly grants: readonly HTTPSource[]
  /** Path prefix. Defaults to `/tenants`. */
  readonly path?: string
  readonly scopes?: TenantScopes
  /** A policy beyond exact scope matching, such as a tenant that manages only itself. */
  readonly authorize?: (context: TenantAuthorizationContext<P>) => APIMaybePromise<boolean>
  /** Maximum JSON request size. Defaults to 64 KiB. */
  readonly maxBodyBytes?: number
  readonly clock?: () => Date
  readonly onError?: (error: unknown, context: TenantFailureContext) => APIMaybePromise<void>
}

/** The tenant management API. Serve it with `combineHTTP([http, tenants])`. @public */
export interface Tenants extends HTTPSource {
  /** Every scope a service can be given, sorted. */
  readonly grantable: readonly string[]
}
