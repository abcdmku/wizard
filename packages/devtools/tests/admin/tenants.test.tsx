/** Onboarding a tenant and looking after its services, against the real management routes. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { Admin, type AdminProps, ScopeExplorer, TenantManager } from '../../src/admin'
import { admin, makeAPI, makeTenantAPI, reader } from './fixture'

let api: ReturnType<typeof makeTenantAPI>
beforeEach(() => {
  api = makeTenantAPI()
})
afterEach(cleanup)

const show = (props: Partial<AdminProps> = {}) =>
  render(
    <Admin
      document={api.document}
      baseUrl="https://api.test"
      fetch={api.fetch}
      headers={admin}
      {...props}
    />,
  )
const press = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole('button', { name }))
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const step = () => screen.getByRole('listitem', { current: 'step' }).textContent
/** One tenant with one service and its key, made without the screen. */
const onboarded = async () => {
  await api.call('POST', '/tenants', { id: 'acme', name: 'Acme' })
  const { data: service } = await api.call('POST', '/tenants/acme/services', {
    name: 'Web shop',
    scopes: ['orders:read'],
  })
  const path = `/tenants/acme/services/${service.id}`
  const { data } = await api.call('POST', `${path}/keys`, {})
  return { path, key: data.key as string }
}
/** 404 is past the sign-in and the scopes: there is no such run. */
const read = async (key: string) => (await api.call('GET', '/api/orders/1', undefined, key)).status

describe('the guide', () => {
  it('leads from nothing to a service whose key works', async () => {
    show()
    expect(await screen.findByText('There are no tenants yet.')).toBeTruthy()
    await press('Onboard a tenant')
    expect(step()).toContain('Tenant')
    type('Name', 'Acme Tools, Inc.')
    expect(screen.getByLabelText<HTMLInputElement>('Id').value).toBe('acme-tools-inc')
    await press('Create the tenant')

    await screen.findByRole('form', { name: 'Service' })
    expect(step()).toContain('Service')
    expect(document.activeElement).toBe(screen.getByLabelText('Name'))
    type('Name', 'Web shop')
    await press('Add the service')
    expect(await screen.findByText('Choose at least one scope.')).toBeTruthy()
    fireEvent.click(screen.getByLabelText(/orders:read/))
    expect(screen.getByRole('status').textContent).toBe('Opens 2 of 4 routes')
    expect(screen.getByText('GET /api/orders/{runId}')).toBeTruthy()
    await press('Add the service')

    await press('Issue the key')
    const shown = await screen.findByRole('region', { name: 'New key' })
    const key = within(shown).getByText(/^owk_/).textContent ?? ''
    expect(screen.getByText(/^curl/).textContent).toContain('https://api.test/api/orders/{runId}')
    expect(screen.getByText(/^curl/).textContent).not.toContain(key)
    await press('Check for a request')
    expect(await screen.findByText('No request with this key yet.')).toBeTruthy()
    expect(await read(key)).toBe(404)
    await press('Check for a request')
    expect(await screen.findByText(/The key works/)).toBeTruthy()

    await press('I stored the key')
    expect(await screen.findByRole('article', { name: 'Acme Tools, Inc.' })).toBeTruthy()
    expect(await screen.findByText(`owk_…${key.slice(-4)}`)).toBeTruthy()
    expect(document.body.textContent).not.toContain(key)
  })

  it('says when an id is taken and keeps what was typed', async () => {
    await onboarded()
    show()
    await press('Onboard a tenant')
    type('Name', 'Acme')
    await press('Create the tenant')
    expect(await screen.findByText(/already a tenant with the id 'acme'/)).toBeTruthy()
    type('Id', 'acme-2')
    await press('Create the tenant')
    expect(await screen.findByRole('form', { name: 'Service' })).toBeTruthy()
  })

  it('can be left after a step and goes on from there', async () => {
    show()
    await press('Onboard a tenant')
    type('Name', 'Acme')
    await press('Create the tenant')
    await press('Later')
    expect(await screen.findByText('Nothing calls the API for this tenant yet.')).toBeTruthy()
    await press('Add a service')
    expect(screen.getByRole('heading', { name: 'Add a service to Acme' })).toBeTruthy()
    expect(step()).toContain('Service')
  })
})

describe('a tenant that exists', () => {
  it('gives a service another scope, which its key has at once', async () => {
    const { key } = await onboarded()
    show()
    const service = within(await screen.findByRole('region', { name: 'Services' }))
    fireEvent.click(await service.findByRole('button', { name: 'Edit' }))
    fireEvent.click(screen.getByLabelText(/orders:create/))
    await press('Save')
    expect(await screen.findByText('orders:create')).toBeTruthy()
    expect((await api.call('POST', '/api/orders', { sku: 'lamp' }, key)).status).toBe(201)
  })

  it('sends only what changed, and lets a scope go that no route needs any more', async () => {
    const { path } = await onboarded()
    const bodies: unknown[] = []
    show({
      fetch: async (request) => {
        if (request.method === 'PATCH') bodies.push(await request.clone().json())
        const response = await api.fetch(request)
        if (request.method !== 'GET' || !request.url.endsWith('/services')) return response
        const { data, ...rest } = await response.json()
        const older = data.map((one: { scopes: string[] }) => ({
          ...one,
          scopes: [...one.scopes, 'orders:refund'],
        }))
        return Response.json({ ...rest, data: older })
      },
    })
    const service = within(await screen.findByRole('region', { name: 'Services' }))
    fireEvent.click(await service.findByRole('button', { name: 'Edit' }))
    expect(screen.getByText('No route needs it')).toBeTruthy()
    fireEvent.click(screen.getByLabelText(/orders:refund/))
    await press('Save')
    await waitFor(() => expect(bodies).toEqual([{ scopes: ['orders:read'] }]))
    expect((await api.call('GET', path)).data.name).toBe('Web shop')
  })

  it('asks before it suspends a tenant, which closes every key below it', async () => {
    const { key } = await onboarded()
    show()
    const card = await screen.findByRole('article', { name: 'Acme' })
    const [suspend] = within(card).getAllByRole('button', { name: 'Suspend' })
    if (suspend !== undefined) fireEvent.click(suspend)
    expect(screen.getByText(/Every key of its services stops working/)).toBeTruthy()
    expect(await read(key)).toBe(404)
    const [confirm] = within(card).getAllByRole('button', { name: 'Suspend' })
    if (confirm !== undefined) fireEvent.click(confirm)
    expect(await screen.findByRole('button', { name: 'Resume' })).toBeTruthy()
    expect(await read(key)).toBe(401)
  })

  it('asks before it revokes a key, and keeps it in the list', async () => {
    const { key } = await onboarded()
    show()
    await press(`Revoke the key that ends in ${key.slice(-4)}`)
    expect(await read(key)).toBe(404)
    await press('Revoke for good')
    expect(await screen.findByText('Revoked', { selector: '.owd-chip' })).toBeTruthy()
    expect(await read(key)).toBe(401)
  })

  it('is found by its name or id, and by its status', async () => {
    await onboarded()
    await api.call('POST', '/tenants', { id: 'globex', name: 'Globex' })
    render(
      <TenantManager
        document={api.document}
        baseUrl="https://api.test"
        fetch={api.fetch}
        headers={admin}
      />,
    )
    expect(await screen.findByText('2 tenants')).toBeTruthy()
    type('Find a tenant', 'GLOB')
    expect(screen.getByRole('article', { name: 'Globex' })).toBeTruthy()
    await press('Suspended')
    expect(screen.getByText('No tenant matches.')).toBeTruthy()
  })

  it('lets a reader look and change nothing', async () => {
    await onboarded()
    show({ headers: reader, scopes: ['tenants:read'] })
    await screen.findByRole('region', { name: 'Keys of Web shop' })
    for (const name of ['Onboard a tenant', 'Rename', 'Add a service', 'New key', 'Edit'])
      expect(screen.getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(true)
    await waitFor(() =>
      expect(screen.getByRole<HTMLButtonElement>('button', { name: /^Revoke/ }).disabled).toBe(
        true,
      ),
    )
  })
})

describe('without createTenants in the API', () => {
  it('leaves the tenants out, and says why when they are asked for', () => {
    const { document, fetch } = makeAPI()
    show({ document, fetch })
    expect(screen.queryByRole('button', { name: 'Tenants' })).toBeNull()
    expect(screen.getByRole('heading', { name: 'Webhooks' })).toBeTruthy()
    cleanup()
    show({ document, fetch, screen: 'tenants' })
    expect(screen.getByText('This API does not manage its tenants.')).toBeTruthy()
  })

  it('tells the scope screen where scopes are given', () => {
    render(<ScopeExplorer document={api.document} />)
    expect(screen.getByText(/To give them to a service, open Tenants/)).toBeTruthy()
    cleanup()
    render(<ScopeExplorer document={makeAPI().document} />)
    expect(screen.getByText(/Nothing here grants access/)).toBeTruthy()
  })
})
