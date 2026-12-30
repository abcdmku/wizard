import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, expect, it } from 'vitest'
import { App } from './App'
import { api, seed } from './api'

beforeAll(seed)
afterEach(cleanup)

const press = async (name: string) => fireEvent.click(await screen.findByRole('button', { name }))
const ask = (method: string, path: string, token: string | null, body?: unknown) =>
  api.fetch(
    new Request(`https://orders.example.com${path}`, {
      method,
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    }),
  )
const isDisabled = (name: string) =>
  screen.getByRole<HTMLButtonElement>('button', { name }).disabled

it('onboards a tenant whose key then opens its own orders only', async () => {
  render(<App />)
  expect(await screen.findByRole('article', { name: 'Acme' })).toBeTruthy()
  await press('Onboard a tenant')
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Initech' } })
  await press('Create the tenant')
  await screen.findByRole('form', { name: 'Service' })
  fireEvent.change(screen.getByLabelText('Name'), { target: { value: 'Reporting' } })
  fireEvent.click(screen.getByLabelText(/orders:create/))
  fireEvent.click(screen.getByLabelText(/orders:read/))
  await press('Add the service')
  await press('Issue the key')
  const key = (await screen.findByText(/^owk_/)).textContent
  const made = await ask('POST', '/api/orders', key, { sku: 'lamp', quantity: 1 })
  expect(made.status).toBe(201)
  const order = `/api/orders/${(await made.json()).data.instanceId}`
  expect((await ask('GET', order, key)).status).toBe(200)
  // The admin has every scope, but belongs to Acme.
  expect((await ask('GET', order, 'admin')).status).toBe(404)
})

it('shows the subscribers, and lets support read without changing anything', async () => {
  render(<App />)
  await press('Webhooks')
  expect(await screen.findByText('warehouse.example.com/hooks/orders')).toBeTruthy()
  fireEvent.click(await screen.findByText('down.example.com/hooks'))
  expect(await screen.findByText('HTTP 503')).toBeTruthy()
  fireEvent.change(screen.getByLabelText(/Signed in as/), { target: { value: 'support' } })
  expect(await screen.findByRole('article', { name: 'Acme' })).toBeTruthy()
  expect(isDisabled('Onboard a tenant')).toBe(true)
  await press('Webhooks')
  expect(await screen.findByText('warehouse.example.com/hooks/orders')).toBeTruthy()
  expect(isDisabled('New subscription')).toBe(true)
})
