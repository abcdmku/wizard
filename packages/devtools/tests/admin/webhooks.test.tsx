/** What a reader can do with subscriptions, against the real management routes. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { WebhookManager, type WebhookManagerProps } from '../../src/admin'
import { admin, makeAPI, reader } from './fixture'

let api: ReturnType<typeof makeAPI>
beforeEach(() => {
  api = makeAPI()
})
afterEach(cleanup)

const show = (props: Partial<WebhookManagerProps> = {}) =>
  render(
    <WebhookManager
      path="/subscriptions/orders"
      events={['order.shipped', 'order.failed']}
      baseUrl="https://api.test"
      fetch={api.fetch}
      headers={admin}
      {...props}
    />,
  )
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const type = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const detail = (endpoint: string) => screen.findByRole('article', { name: endpoint })

describe('a new subscription', () => {
  it('is created, selected, and shows its secret until the reader stored it', async () => {
    show()
    expect(await screen.findByText('There are no subscriptions yet.')).toBeTruthy()
    press('New subscription')
    type('Endpoint', 'https://hooks.example.com/orders')
    type('Description', 'Warehouse')
    fireEvent.click(screen.getByLabelText('order.shipped'))
    press('Create')
    expect(
      within(await detail('https://hooks.example.com/orders')).getByText('Active'),
    ).toBeTruthy()
    expect(screen.getByRole('region', { name: 'Signing secret' }).textContent).toContain('whsec_')
    press('I stored it')
    expect(document.body.textContent).not.toContain('whsec_')
  })

  it.each([
    ['is still loading', () => new Promise<Response>(() => {})],
    ['did not load', async () => new Response(null, { status: 503 })],
  ])('shows its secret when the list %s, and can still be changed', async (_, answerList) => {
    show({
      fetch: async (request) =>
        request.method === 'GET' && new URL(request.url).pathname === '/subscriptions/orders'
          ? answerList()
          : api.fetch(request),
    })
    press('New subscription')
    type('Endpoint', 'https://hooks.example.com/orders')
    fireEvent.click(screen.getByLabelText('All events'))
    press('Create')
    const shown = within(await detail('https://hooks.example.com/orders'))
    expect(shown.getByRole('region', { name: 'Signing secret' }).textContent).toContain('whsec_')
    press('Pause')
    press('Pause')
    expect(await shown.findByText('Paused')).toBeTruthy()
    press('Delete')
    press('Delete')
    await waitFor(() =>
      expect(
        screen.queryByRole('article', { name: 'https://hooks.example.com/orders' }),
      ).toBeNull(),
    )
  })

  it('keeps what was typed when the API refuses it, and says why', async () => {
    show()
    press('New subscription')
    type('Endpoint', 'https://127.0.0.1/orders')
    press('Create')
    expect(screen.getByText('Choose at least one event.')).toBeTruthy()
    fireEvent.click(screen.getByLabelText('All events'))
    press('Create')
    expect(await screen.findByText(/public network/)).toBeTruthy()
    expect(screen.getByLabelText<HTMLInputElement>('Endpoint').value).toBe(
      'https://127.0.0.1/orders',
    )
  })
})

describe('an existing subscription', () => {
  const endpoint = 'https://hooks.example.com/orders'
  beforeEach(async () => {
    await api.subscribe(endpoint)
  })

  it('changes only the fields the reader changed', async () => {
    const bodies: unknown[] = []
    show({
      fetch: async (request) => {
        if (request.method === 'PATCH') bodies.push(await request.clone().json())
        return api.fetch(request)
      },
    })
    await detail(endpoint)
    press('Edit')
    type('Endpoint', 'https://hooks.example.com/v2')
    press('Save')
    await detail('https://hooks.example.com/v2')
    expect(bodies).toEqual([{ endpoint: 'https://hooks.example.com/v2' }])
  })

  it('asks before it pauses, replaces the secret or deletes', async () => {
    show()
    const shown = within(await detail(endpoint))
    press('Pause')
    expect(shown.getByText(/Events published until you resume are not sent/)).toBeTruthy()
    press('Keep it')
    expect(shown.getByText('Active')).toBeTruthy()
    press('Pause')
    press('Pause')
    expect(await shown.findByText('Paused')).toBeTruthy()
    press('Resume')
    expect(await shown.findByText('Active')).toBeTruthy()
    press('Replace secret')
    press('Replace')
    expect((await screen.findByRole('region', { name: 'Signing secret' })).textContent).toContain(
      btoa('second secret with enough entropy'),
    )
    press('Delete')
    press('Delete')
    expect(await screen.findByText('There are no subscriptions yet.')).toBeTruthy()
    expect(document.body.textContent).not.toContain('whsec_')
  })

  it('says why the API disabled it, and retries a delivery after it resumed', async () => {
    await api.publish('order.shipped', { orderId: '1', parcel: { weight: 2 } })
    api.answerWith(500)
    await api.publish('order.shipped', { orderId: '2', parcel: { weight: 2 } })
    show()
    const log = within(await screen.findByRole('region', { name: 'Deliveries' }))
    expect(await log.findByText('HTTP 500')).toBeTruthy()
    expect(log.getByText('HTTP 204')).toBeTruthy()
    expect(screen.getByText(/HTTP 500. Resume it to send again./)).toBeTruthy()
    const retry = () => log.getByRole<HTMLButtonElement>('button', { name: 'Retry' })
    expect(retry().disabled).toBe(true)
    press('Resume')
    await waitFor(() => expect(retry().disabled).toBe(false))
    fireEvent.click(log.getByRole('button', { name: 'Failed' }))
    await waitFor(() => expect(log.queryByText('HTTP 204')).toBeNull())
    fireEvent.click(retry())
    expect(await within(log.getByRole('table')).findByText('Queued')).toBeTruthy()
    expect(log.queryByRole('button', { name: 'Retry' })).toBeNull()
  })

  it('filters the list and asks again on refresh', async () => {
    show()
    await detail(endpoint)
    fireEvent.change(screen.getByLabelText('Event'), { target: { value: 'order.failed' } })
    expect(await screen.findByText('No subscription matches.')).toBeTruthy()
    await api.subscribe('https://hooks.example.com/failures', ['order.failed'])
    press('Refresh the subscriptions')
    await detail('https://hooks.example.com/failures')
  })

  it('names the scope a caller lacks, and can disable what changes something', async () => {
    const { rerender } = show({ headers: reader })
    await detail(endpoint)
    press('Delete')
    press('Delete')
    expect(await screen.findByText(/It needs orders:webhooks:write/)).toBeTruthy()
    rerender(
      <WebhookManager
        path="/subscriptions/orders"
        events={[]}
        baseUrl="https://api.test"
        fetch={api.fetch}
        headers={reader}
        canWrite={false}
      />,
    )
    for (const name of ['New subscription', 'Edit', 'Pause', 'Replace secret', 'Delete'])
      expect(screen.getByRole<HTMLButtonElement>('button', { name }).disabled).toBe(true)
  })
})

it('asks for headers on each request, and says so when the API cannot be reached', async () => {
  const headers = vi.fn(() => admin)
  show({ headers })
  await screen.findByText('There are no subscriptions yet.')
  press('Refresh the subscriptions')
  await waitFor(() => expect(headers).toHaveBeenCalledTimes(2))
  cleanup()
  show({ fetch: () => Promise.reject(new TypeError('Failed to fetch')) })
  expect(await screen.findByText('Failed to fetch')).toBeTruthy()
})
