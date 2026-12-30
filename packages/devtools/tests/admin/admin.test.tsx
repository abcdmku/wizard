/** The endpoint and scope screens, and `<Admin>` around all three. */
import type { OpenAPIDocument } from '@openwizard/http'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Admin, EndpointExplorer, ScopeExplorer } from '../../src/admin'
import { ALL, admin, makeAPI } from './fixture'

let api: ReturnType<typeof makeAPI>
beforeEach(() => {
  api = makeAPI()
})
afterEach(() => {
  cleanup()
  vi.unstubAllGlobals()
})

const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }))
const choose = (label: string, value: string) =>
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
const article = (name: string) => within(screen.getByRole('article', { name }))

describe('EndpointExplorer', () => {
  it('says what a route takes, what it answers and which scope it needs', () => {
    render(<EndpointExplorer document={api.document} />)
    press(/Create a run of orders/)
    const route = article('Create a run of orders')
    expect(route.getByText('POST /api/orders')).toBeTruthy()
    expect(route.getByText('orders:create')).toBeTruthy()
    expect(within(route.getByRole('region', { name: 'Body' })).getByText('sku')).toBeTruthy()
    expect(route.getByText('What was ordered')).toBeTruthy()
    expect(route.getByText(/In the header. A retry with the same key/)).toBeTruthy()
  })

  it('separates the webhooks the API receives from those it sends', () => {
    render(<EndpointExplorer document={api.document} />)
    press('Sent webhooks')
    press(/order.shipped delivery/)
    const sent = article('order.shipped delivery')
    expect(sent.getByText(/calls each endpoint that subscribed/)).toBeTruthy()
    // Nested fields appear when the reader opens the object that holds them.
    expect(sent.queryByText('parcel')).toBeNull()
    openField('data')
    openField('parcel')
    expect(sent.getByText('weight')).toBeTruthy()
    press('Sent webhooks')
    expect(screen.getByRole('button', { name: 'Sent webhooks' }).ariaPressed).toBe('false')
    press('Received webhooks')
    expect(article('Receive payment.captured').getByText(/The signature proves/)).toBeTruthy()
  })

  it('finds a route by its scope, and copies it as curl without a credential', async () => {
    const writeText = vi.fn(async () => {})
    vi.stubGlobal('navigator', { ...navigator, clipboard: { writeText } })
    render(<EndpointExplorer document={api.document} baseUrl="https://api.example.com/v1" />)
    choose('Find an endpoint', 'webhooks:write')
    press(/Update a webhook subscription/)
    press('Copy as curl')
    expect(writeText).toHaveBeenCalledWith(
      [
        "curl 'https://api.example.com/v1/subscriptions/orders/{subscriptionId}'",
        '-X PATCH',
        "-H 'authorization: Bearer {token}'",
        "-H 'content-type: application/json'",
        "-d '{}'",
      ].join(' \\\n  '),
    )
    choose('Find an endpoint', 'nothing like this')
    expect(screen.getByText('No endpoint matches.')).toBeTruthy()
  })

  it('leads back to the list, for a reader on a narrow screen', () => {
    render(<EndpointExplorer document={api.document} />)
    const [first] = screen.getAllByRole('article')
    press(/Update a webhook subscription/)
    expect(screen.getByRole('article', { name: 'Update a webhook subscription' })).toBeTruthy()
    press('All endpoints')
    expect(screen.getByRole('article').ariaLabel).toBe(first?.ariaLabel)
  })

  it('draws a schema that contains itself', () => {
    const tree = { type: 'object', properties: { child: { $ref: '#/components/schemas/Tree' } } }
    const [path = '', item] = Object.entries(api.document.paths)[0] ?? []
    const [method = '', operation] = Object.entries(item ?? {})[0] ?? []
    const document = {
      ...api.document,
      paths: {
        [path]: {
          [method]: {
            ...operation,
            requestBody: {
              content: { 'application/json': { schema: { $ref: '#/components/schemas/Tree' } } },
            },
          },
        },
      },
      components: { schemas: { ...api.document.components.schemas, Tree: tree } },
    } as OpenAPIDocument
    render(<EndpointExplorer document={document} />)
    openField('child')
    expect(screen.getAllByText('child')).toHaveLength(2)
  })
})

describe('ScopeExplorer', () => {
  it('shows what the chosen scopes open and what the others would add', () => {
    const onSelectedChange = vi.fn()
    render(<ScopeExplorer document={api.document} onSelectedChange={onSelectedChange} />)
    const total = screen.getByRole('status').textContent
    expect(total).toMatch(/^Opens 0 of \d+ routes$/)
    expect(screen.getAllByText('Needs orders:webhooks:write').length).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('checkbox', { name: /orders:webhooks:read/ }))
    expect(onSelectedChange).toHaveBeenLastCalledWith(['orders:webhooks:read'])
    expect(screen.getByRole('status').textContent).toMatch(/^Opens 3 of/)
    press('Open')
    expect(screen.getByText('List webhook subscriptions')).toBeTruthy()
    expect(screen.queryByText('Create a webhook subscription')).toBeNull()
  })

  it('leaves the choice to the app that holds it', () => {
    render(<ScopeExplorer document={api.document} selected={ALL} />)
    expect(screen.getByRole('status').textContent).toMatch(/^Opens (\d+) of \1 routes$/)
    fireEvent.click(screen.getByRole('checkbox', { name: /orders:create/ }))
    expect(screen.getByRole('checkbox', { name: /orders:create/ })).toHaveProperty('checked', true)
  })
})

describe('Admin', () => {
  it('reads the document from a URL and finds the subscriptions in it', async () => {
    const fetch = async (request: Request) =>
      request.url === 'https://api.test/openapi.json'
        ? Response.json(api.document)
        : api.fetch(request)
    await api.subscribe('https://hooks.example.com/orders')
    render(
      <Admin document="/openapi.json" baseUrl="https://api.test" fetch={fetch} headers={admin} />,
    )
    expect(await screen.findByText('Orders API')).toBeTruthy()
    expect(
      await screen.findByRole('article', { name: 'https://hooks.example.com/orders' }),
    ).toBeTruthy()
    press('Endpoints')
    expect(screen.getByRole('navigation', { name: 'Endpoints' })).toBeTruthy()
    press('Scopes')
    expect(screen.getByRole('status').textContent).toContain('Opens 0 of')
  })

  it('explains a URL that answers with something else', async () => {
    render(
      <Admin
        document="/openapi.json"
        baseUrl="https://api.test"
        fetch={async () => new Response('<html>')}
      />,
    )
    expect(await screen.findByText(/did not answer with an OpenAPI 3.1 document/)).toBeTruthy()
  })

  it('disables what the scopes of the caller do not allow', async () => {
    render(
      <Admin
        document={api.document}
        baseUrl="https://api.test"
        fetch={api.fetch}
        headers={admin}
        scopes={['orders:webhooks:read']}
        actions={<button type="button">Sign out</button>}
      />,
    )
    await screen.findByText('There are no subscriptions yet.')
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'New subscription' }).disabled,
    ).toBe(true)
    expect(screen.getByRole('button', { name: 'Sign out' })).toBeTruthy()
    press('Scopes')
    expect(screen.getByRole('status').textContent).toMatch(/^Opens 3 of/)
  })

  it('says how to add webhooks to an API that sends none', () => {
    const { webhooks: _, ...rest } = api.document
    const document: OpenAPIDocument = { ...rest, paths: {} }
    render(<Admin document={document} />)
    expect(screen.getByText(/This API sends no webhooks/)).toBeTruthy()
  })
})

/** jsdom does not toggle a `<details>` when its summary is pressed. */
function openField(name: string) {
  const field = screen.getAllByText(name, { selector: 'summary code' }).at(-1)
  const details = field?.closest('details')
  if (!details) throw new Error(`no nested field '${name}'`)
  details.open = true
  fireEvent(details, new Event('toggle'))
}
