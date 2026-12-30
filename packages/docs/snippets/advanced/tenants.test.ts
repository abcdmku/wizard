import { afterEach, expect, it, vi } from 'vitest'
import { api } from './tenants'

afterEach(() => vi.unstubAllEnvs())

it('tenants: onboards a service, whose key opens only its scopes and only the run API', async () => {
  vi.stubEnv('STAFF_TOKEN', 'staff token')
  const call = async (method: string, path: string, token: string, body?: unknown) => {
    const response = await api.fetch(
      new Request(`https://api.test${path}`, {
        method,
        headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
        ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      }),
    )
    return { status: response.status, ...(await response.json()) }
  }
  await call('POST', '/tenants', 'staff token', { id: 'acme', name: 'Acme' })
  const service = await call('POST', '/tenants/acme/services', 'staff token', {
    name: 'Web shop',
    scopes: ['approval:read'],
  })
  const { data } = await call(
    'POST',
    `/tenants/acme/services/${service.data.id}/keys`,
    'staff token',
    {},
  )
  expect((await call('GET', '/api/approval/unknown', data.key)).status).toBe(404)
  expect((await call('POST', '/api/approval', data.key, {})).status).toBe(403)
  expect((await call('GET', '/tenants', data.key)).status).toBe(401)
})
