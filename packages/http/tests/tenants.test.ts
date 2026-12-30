import { defineWizard } from '@openwizard/core'
import { describe, expect, it, vi } from 'vitest'
import { z } from 'zod'
import {
  combineHTTP,
  createBearerScopeProvider,
  createHTTP,
  createKeyScopeProvider,
  createMemoryTenantStore,
  createMemoryWebhookStore,
  createTenants,
  createWebhookSubscriptions,
  type HTTPSource,
  type TenantStore,
  type TenantsOptions,
} from '../src'

const start = Date.parse('2026-08-19T12:00:00.000Z')
const order = defineWizard({ name: 'orders', context: z.object({ sku: z.string() }) }, (b) =>
  b.steps({ ship: b.step({ run: () => 'shipped' }) }),
)
const staff = createBearerScopeProvider<string>({
  verify: (token) =>
    token === 'admin'
      ? { tenantId: 'home', principal: token, scopes: ['tenants:read', 'tenants:write'] }
      : token === 'support'
        ? { tenantId: 'home', principal: token, scopes: ['tenants:read'] }
        : null,
})

function setup(
  options: Partial<TenantsOptions<string>> = {},
  store: TenantStore = createMemoryTenantStore(),
) {
  let time = start
  const clock = () => new Date(time)
  const onKeyError = vi.fn()
  const seen: { tenantId: string; principal: unknown }[] = []
  const auth = createKeyScopeProvider<string>({
    store,
    clock,
    onError: onKeyError,
    verify: (token) =>
      token === 'person' ? { tenantId: 'home', principal: 'ada', scopes: ['orders:read'] } : null,
  })
  const http = createHTTP(order, {
    auth,
    runs: {
      get: ({ tenantId, principal }) => {
        seen.push({ tenantId, principal })
        return undefined
      },
      create: ({ input }) => order.create(input),
    },
    access: { run: ['create', 'read'], steps: {} },
  })
  const hooks = createWebhookSubscriptions({
    id: 'orders',
    auth,
    store: createMemoryWebhookStore(),
    events: { 'order.shipped': z.object({ orderId: z.string() }) },
  })
  const tenants = createTenants({ store, auth: staff, grants: [http, hooks], clock, ...options })
  const app = combineHTTP([http, hooks, tenants])
  const call = async (method: string, path: string, body?: unknown, token = 'admin') => {
    const response = await app.fetch(
      new Request(`https://api.test${path}`, {
        method,
        headers: {
          authorization: `Bearer ${token}`,
          ...(body === undefined ? {} : { 'content-type': 'application/json' }),
        },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    )
    const answer = await response.json()
    return { status: response.status, ...answer }
  }
  /** Onboard one service of a new tenant and return where it is and its key. */
  const onboard = async (id = 'acme', scopes: readonly string[] = ['orders:read']) => {
    await call('POST', '/tenants', { id, name: id })
    const service = await call('POST', `/tenants/${id}/services`, { name: 'Shop', scopes })
    const path = `/tenants/${id}/services/${service.data.id}`
    const issued = await call('POST', `${path}/keys`, {})
    return { path, serviceId: service.data.id, keyId: issued.data.id, key: issued.data.key }
  }
  return {
    app,
    call,
    onboard,
    seen,
    store,
    tenants,
    onKeyError,
    advance: (ms: number) => {
      time += ms
    },
    read: (key: string) => call('GET', '/api/orders/run-1', undefined, key),
  }
}

describe('onboarding a service', () => {
  it('signs a service in by its key, with its tenant and only its scopes', async () => {
    const { call, onboard, read, seen } = setup()
    const { key, keyId, serviceId } = await onboard()
    // 404 means the caller got past the sign-in and the scopes. There is no such run.
    expect((await read(key)).status).toBe(404)
    expect(seen).toEqual([
      { tenantId: 'acme', principal: { kind: 'service', id: serviceId, name: 'Shop', keyId } },
    ])
    expect(await call('POST', '/api/orders', { sku: 'lamp' }, key)).toMatchObject({
      status: 403,
      requiredScopes: ['orders:create'],
    })
  })

  it('shows a key once and stores only its hash', async () => {
    const { call, onboard, store } = setup()
    const { path, key, keyId, serviceId } = await onboard()
    expect(key).toMatch(/^owk_[0-9a-f]{32}_[A-Za-z0-9_-]{43}$/)
    const listed = await call('GET', `${path}/keys`)
    expect(listed.data).toEqual([
      { id: keyId, tenantId: 'acme', serviceId, hint: key.slice(-4), createdAt: start },
    ])
    const stored = JSON.stringify(await store.findKey(keyId))
    expect(stored).not.toContain(key)
    expect(stored).not.toContain(key.split('_').slice(2).join('_'))
  })

  it('offers the scopes of the routes in grants and refuses any other', async () => {
    const { app, call, tenants } = setup()
    expect(tenants.grantable).toEqual([
      'orders:create',
      'orders:read',
      'orders:webhooks:read',
      'orders:webhooks:write',
    ])
    const { schemas } = app.openAPI({ title: 'Orders', version: '1' }).components
    expect(schemas.TenantServiceInput).toMatchObject({
      properties: { scopes: { items: { enum: tenants.grantable } } },
    })
    await call('POST', '/tenants', { id: 'acme', name: 'Acme' })
    for (const scope of ['tenants:write', 'orders:refund']) {
      const refused = await call('POST', '/tenants/acme/services', { name: 'x', scopes: [scope] })
      expect(refused).toMatchObject({ status: 400, code: 'TENANT_SCOPE_NOT_GRANTABLE' })
    }
  })

  it('cannot be set up so that a service manages tenants', () => {
    const { tenants } = setup()
    const build = (grants: readonly HTTPSource[]) => () =>
      createTenants({ store: createMemoryTenantStore(), auth: staff, grants })
    expect(build([tenants])).toThrow(/could manage every tenant/)
    expect(build([])).toThrow(/require no scope/)
  })
})

describe('taking access away', () => {
  it('closes a key when it is revoked, and keeps it in the list', async () => {
    const { advance, call, onboard, read } = setup()
    const { path, key, keyId } = await onboard()
    advance(1_000)
    expect((await call('POST', `${path}/keys/${keyId}/revoke`)).data.revokedAt).toBe(start + 1_000)
    expect((await read(key)).status).toBe(401)
    advance(1_000)
    expect((await call('POST', `${path}/keys/${keyId}/revoke`)).data.revokedAt).toBe(start + 1_000)
    expect((await call('GET', `${path}/keys`)).data).toHaveLength(1)
  })

  it('closes a key when it expires', async () => {
    const { advance, call, onboard, read } = setup()
    const { path } = await onboard()
    const { data } = await call('POST', `${path}/keys`, { expiresAt: start + 60_000 })
    advance(59_999)
    expect((await read(data.key)).status).toBe(404)
    advance(1)
    expect((await read(data.key)).status).toBe(401)
    expect((await call('POST', `${path}/keys`, { expiresAt: start })).status).toBe(400)
  })

  it('closes every key below a suspended service or tenant until it is active again', async () => {
    const { call, onboard, read } = setup()
    const { path, key } = await onboard()
    for (const at of [path, '/tenants/acme']) {
      expect((await call('PATCH', at, { status: 'suspended' })).data.status).toBe('suspended')
      expect((await read(key)).status).toBe(401)
      await call('PATCH', at, { status: 'active' })
      expect((await read(key)).status).toBe(404)
    }
  })

  it('applies new scopes to the keys that exist', async () => {
    const { call, onboard, read } = setup()
    const { path, key } = await onboard()
    await call('PATCH', path, { scopes: ['orders:create'] })
    expect((await read(key)).status).toBe(403)
    expect((await call('POST', '/api/orders', { sku: 'lamp' }, key)).status).toBe(201)
  })

  it('refuses a key whose id is known and whose secret is not', async () => {
    const { onboard, read } = setup()
    const { key } = await onboard()
    const last = key.endsWith('A') ? 'B' : 'A'
    expect((await read(`${key.slice(0, -1)}${last}`)).status).toBe(401)
    expect((await read(key.replace(/_[0-9a-f]{32}_/, `_${'0'.repeat(32)}_`))).status).toBe(401)
  })
})

describe('the management routes', () => {
  it('keep services out and let a reader read', async () => {
    const { call, onboard } = setup()
    const { key } = await onboard()
    expect((await call('GET', '/tenants', undefined, key)).status).toBe(401)
    expect((await call('GET', '/tenants', undefined, 'support')).data).toHaveLength(1)
    expect(await call('POST', '/tenants', { name: 'x' }, 'support')).toMatchObject({
      status: 403,
      requiredScopes: ['tenants:write'],
    })
  })

  it('find a service or a key only below its own tenant', async () => {
    const { call, onboard, read } = setup()
    const acme = await onboard('acme')
    await onboard('globex')
    const wrong = `/tenants/globex/services/${acme.serviceId}`
    expect((await call('GET', wrong)).status).toBe(404)
    expect((await call('PATCH', wrong, { name: 'x' })).status).toBe(404)
    expect((await call('GET', `${wrong}/keys`)).status).toBe(404)
    expect((await call('POST', `${wrong}/keys`, {})).status).toBe(404)
    expect((await call('POST', `${wrong}/keys/${acme.keyId}/revoke`)).status).toBe(404)
    expect((await read(acme.key)).status).toBe(404)
  })

  it('check ids, names, statuses and unknown fields', async () => {
    const { call } = setup()
    expect((await call('POST', '/tenants', { id: 'acme', name: ' Acme ' })).data.name).toBe('Acme')
    expect(await call('POST', '/tenants', { id: 'acme', name: 'Other' })).toMatchObject({
      status: 409,
      code: 'TENANT_EXISTS',
    })
    expect((await call('POST', '/tenants', { name: 'Globex' })).data.id).toMatch(/^[0-9a-f-]{36}$/)
    for (const body of [{ id: 'a/b', name: 'x' }, { name: '' }, { name: 'x', admin: true }, []])
      expect((await call('POST', '/tenants', body)).code).toBe('TENANT_INVALID_BODY')
    for (const body of [{}, { status: 'gone' }, { name: 'x'.repeat(101) }])
      expect((await call('PATCH', '/tenants/acme', body)).status).toBe(400)
    expect((await call('GET', '/tenants/nobody')).status).toBe(404)
    expect((await call('GET', '/tenants/nobody/services')).status).toBe(404)
  })

  it('ask authorize with the tenant the caller wants', async () => {
    const { call } = setup({
      authorize: ({ identity, tenantId, requiredScopes }) =>
        requiredScopes.every((scope) => identity.scopes.includes(scope)) && tenantId !== 'acme',
    })
    await call('POST', '/tenants', { id: 'acme', name: 'Acme' })
    expect((await call('GET', '/tenants/acme')).status).toBe(403)
    expect((await call('GET', '/tenants/globex')).status).toBe(404)
  })

  it('answer 500 without the reason, and tell onError', async () => {
    const onError = vi.fn()
    const failing = {
      ...createMemoryTenantStore(),
      listTenants: () => {
        throw new Error('connection string leaked')
      },
    }
    const { call } = setup({ onError }, failing)
    const answer = await call('GET', '/tenants')
    expect(answer).toMatchObject({ status: 500, code: 'INTERNAL_ERROR' })
    expect(JSON.stringify(answer)).not.toContain('leaked')
    expect(onError).toHaveBeenCalledWith(
      expect.any(Error),
      expect.objectContaining({ operation: 'tenant:list' }),
    )
  })
})

describe('createKeyScopeProvider', () => {
  it('passes every other token to verify', async () => {
    const { read, seen } = setup()
    expect((await read('person')).status).toBe(404)
    expect(seen).toEqual([{ tenantId: 'home', principal: 'ada' }])
    expect((await read('owk_short')).status).toBe(401)
  })

  it('stores the last use at most once a minute, and works when that fails', async () => {
    const memory = createMemoryTenantStore()
    const touchKey = vi.fn(memory.touchKey)
    const { advance, onboard, onKeyError, read } = setup({}, { ...memory, touchKey })
    const { key, keyId } = await onboard()
    await read(key)
    advance(59_999)
    await read(key)
    expect(touchKey.mock.calls).toEqual([[keyId, start]])
    advance(1)
    touchKey.mockRejectedValueOnce(new Error('read only'))
    expect((await read(key)).status).toBe(404)
    expect(onKeyError).toHaveBeenCalledWith(expect.any(Error), { keyId })
    touchKey.mockRejectedValueOnce(new Error('read only'))
    onKeyError.mockRejectedValueOnce(new Error('no log either'))
    expect((await read(key)).status).toBe(404)
  })
})
