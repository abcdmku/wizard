import { afterEach, expect, it, vi } from 'vitest'
import { serve } from './admin-api'

afterEach(() => vi.unstubAllEnvs())

it('admin: serves the document the screens read, and the subscription routes in it', async () => {
  vi.stubEnv('ADMIN_TOKEN', 'secret')
  const get = async (path: string, token = '') =>
    serve(new Request(`https://api.test${path}`, { headers: { authorization: `Bearer ${token}` } }))
  const document = await (await get('/openapi.json')).json()
  expect(document.info.title).toBe('Approvals')
  expect(document.paths).toHaveProperty(['/subscriptions/approval'])
  expect(await (await get('/subscriptions/approval', 'secret')).json()).toEqual({
    ok: true,
    data: [],
  })
  expect((await get('/subscriptions/approval', 'guess')).status).toBe(401)
})
