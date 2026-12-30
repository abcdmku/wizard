import type { APIMaybePromise, ScopeIdentity, ScopeProvider } from './auth'
import { type BearerScopeProviderOptions, createBearerScopeProvider } from './scopes'
import { constantTimeEqual } from './signature'
import type { TenantKey, TenantKeyOwner, TenantStore } from './tenant-types'

const FORMAT = /^owk_([0-9a-f]{32})_[A-Za-z0-9_-]{43}$/
const TOUCH_EVERY_MS = 60_000

/** The service behind a request that carried one of its keys. @public */
export interface ServicePrincipal {
  readonly kind: 'service'
  readonly id: string
  readonly name: string
  readonly keyId: string
}

/** Options of `createKeyScopeProvider`. @public */
export interface KeyScopeProviderOptions<P>
  extends Omit<BearerScopeProviderOptions<ServicePrincipal | P>, 'verify'> {
  /** The store that `createTenants` writes to. */
  readonly store: Pick<TenantStore, 'findKey' | 'touchKey'>
  /** Verifies every bearer token that is not a service key, such as the token of a person. */
  readonly verify?: (token: string, request: Request) => APIMaybePromise<ScopeIdentity<P> | null>
  readonly clock?: () => Date
  /** Called when the time of last use could not be stored. The request goes on. */
  readonly onError?: (error: unknown, context: { readonly keyId: string }) => APIMaybePromise<void>
}

/**
 * Sign in the services of `createTenants` by the key in `Authorization: Bearer`. A key stops
 * working when it expires or is revoked, and while its service or its tenant is suspended.
 * The store is read for every request, so each of these counts from the next request on. A stream
 * that is open already goes on until it ends.
 * @public
 */
export function createKeyScopeProvider<P = never>(
  options: KeyScopeProviderOptions<P>,
): ScopeProvider<ServicePrincipal | P> {
  const { store, verify, clock = () => new Date(), onError, ...bearer } = options
  return createBearerScopeProvider<ServicePrincipal | P>({
    ...bearer,
    verify: async (token, request) => {
      const keyId = FORMAT.exec(token)?.[1]
      if (keyId === undefined) return verify?.(token, request) ?? null
      const owner = await store.findKey(keyId)
      const now = clock().getTime()
      if (owner === undefined || !isOpen(owner, now)) return null
      if (!constantTimeEqual(await hashOf(token), owner.key.hash)) return null
      if (now - (owner.key.lastUsedAt ?? 0) >= TOUCH_EVERY_MS) {
        try {
          await store.touchKey(keyId, now)
        } catch (error) {
          try {
            await onError?.(error, { keyId })
          } catch {
            // The key is good, so a failing observer does not turn the request away either.
          }
        }
      }
      const { service, tenant } = owner
      return {
        tenantId: tenant.id,
        principal: { kind: 'service', id: service.id, name: service.name, keyId },
        scopes: service.scopes,
      }
    },
  })
}

function isOpen({ key, service, tenant }: TenantKeyOwner, now: number): boolean {
  return (
    key.revokedAt === undefined &&
    (key.expiresAt === undefined || key.expiresAt > now) &&
    service.status === 'active' &&
    tenant.status === 'active'
  )
}

/** A new key and what a store may know of it. 256 random bits need no slow hash. */
export async function issueKey(
  fields: Pick<TenantKey, 'tenantId' | 'serviceId' | 'createdAt' | 'expiresAt'>,
): Promise<{ readonly key: string; readonly stored: TenantKey }> {
  const id = crypto.randomUUID().replaceAll('-', '')
  const secret = btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(32))))
    .replaceAll('+', '-')
    .replaceAll('/', '_')
    .replaceAll('=', '')
  const key = `owk_${id}_${secret}`
  return { key, stored: { id, ...fields, hash: await hashOf(key), hint: key.slice(-4) } }
}

async function hashOf(key: string): Promise<string> {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(key))
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('')
}
