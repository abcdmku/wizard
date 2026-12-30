/** What the admin screens read from an OpenAPI document: operations, scopes and subscriptions. */
import type { OpenAPIDocument } from '@openwizard/http'
import { isRecord, textsOf } from './connection'

/** `request` is a route callers use, `receives` a signed webhook route, `sends` a callback. */
export type OperationKind = 'request' | 'receives' | 'sends'

export interface Operation {
  /** Its key in lists. Unique in the document. */
  readonly key: string
  readonly kind: OperationKind
  readonly method: string
  /** The path of a route, or the name of a callback. */
  readonly path: string
  readonly group: string
  readonly summary: string
  readonly description: string
  /** Every scope a caller needs. Empty for a public or signed route. */
  readonly scopes: readonly string[]
  readonly parameters: readonly Parameter[]
  readonly body: Schema | undefined
  readonly responses: readonly Answer[]
}

export interface Parameter {
  readonly name: string
  readonly in: string
  readonly isRequired: boolean
  readonly description: string
  readonly schema: Schema
}

export interface Answer {
  readonly status: string
  readonly description: string
  readonly body: Schema | undefined
}

export type Schema = { readonly [keyword: string]: unknown }

export interface Scope {
  readonly name: string
  readonly description: string
  readonly operations: readonly Operation[]
}

/** The management routes of one `createWebhookSubscriptions`. */
export interface SubscriptionAPI {
  readonly id: string
  readonly path: string
  readonly events: readonly string[]
  readonly writeScopes: readonly string[]
}

/** The management routes of `createTenants`. */
export interface TenantAPI {
  readonly path: string
  /** The scopes a service can be given. */
  readonly grantable: readonly string[]
  readonly writeScopes: readonly string[]
}

const METHODS = ['get', 'post', 'put', 'patch', 'delete', 'head', 'options', 'trace']
const text = (value: unknown) => (typeof value === 'string' ? value : '')

/** Every operation in document order: routes first, then the callbacks the API sends. */
export function operationsOf(document: OpenAPIDocument): readonly Operation[] {
  const routes = Object.entries(document.paths).flatMap(([path, item]) =>
    METHODS.flatMap((method) => {
      const raw: unknown = item[method]
      if (!isRecord(raw)) return []
      const kind = raw['x-standard-webhooks'] === undefined ? 'request' : 'receives'
      return [operationOf(document, raw, kind, method, path)]
    }),
  )
  const callbacks = Object.entries(document.webhooks ?? {}).map(([name, { post }]) =>
    operationOf(document, { ...post }, 'sends', 'post', name),
  )
  return [...routes, ...callbacks]
}

function operationOf(
  document: OpenAPIDocument,
  raw: Schema,
  kind: OperationKind,
  method: string,
  path: string,
): Operation {
  const parameters = Array.isArray(raw.parameters) ? raw.parameters : []
  const responses = isRecord(raw.responses) ? raw.responses : {}
  return {
    key: `${kind} ${method} ${path}`,
    kind,
    method: method.toUpperCase(),
    path,
    group: textsOf(raw.tags)[0] ?? '',
    summary: text(raw.summary) || text(raw.operationId) || path,
    description: text(raw.description),
    scopes: scopesOf(raw),
    parameters: parameters.flatMap((given: unknown) => {
      const parameter = follow(document, given)
      return parameter === undefined
        ? []
        : [
            {
              name: text(parameter.name),
              in: text(parameter.in),
              isRequired: parameter.required === true,
              description: text(parameter.description),
              schema: isRecord(parameter.schema) ? parameter.schema : {},
            },
          ]
    }),
    body: bodyOf(document, raw.requestBody),
    responses: Object.entries(responses).map(([status, given]) => {
      const response = follow(document, given)
      return {
        status,
        description: text(response?.description),
        body: bodyOf(document, response),
      }
    }),
  }
}

/** OpenAPI lists scopes only for OAuth schemes, so the generated extension comes first. */
function scopesOf(raw: Schema): readonly string[] {
  if (Array.isArray(raw['x-required-scopes'])) return textsOf(raw['x-required-scopes'])
  const schemes: readonly unknown[] = Array.isArray(raw.security) ? raw.security : []
  const [first] = schemes
  return isRecord(first) ? [...new Set(Object.values(first).flatMap(textsOf))] : []
}

function bodyOf(document: OpenAPIDocument, given: unknown): Schema | undefined {
  const content = follow(document, given)?.content
  if (!isRecord(content)) return undefined
  const media = content['application/json'] ?? Object.values(content)[0]
  return isRecord(media) && isRecord(media.schema) ? media.schema : undefined
}

/** The definition behind `$ref`, or the value itself. `undefined` for a reference to nothing. */
export function follow(document: OpenAPIDocument, value: unknown): Schema | undefined {
  let at = value
  for (let hops = 0; isRecord(at) && typeof at.$ref === 'string'; hops++) {
    if (hops > 20 || !at.$ref.startsWith('#/')) return undefined
    at = at.$ref
      .slice(2)
      .split('/')
      .map((part) => decodeURIComponent(part).replaceAll('~1', '/').replaceAll('~0', '~'))
      .reduce<unknown>((node, part) => (isRecord(node) ? node[part] : undefined), document)
  }
  return isRecord(at) ? at : undefined
}

/** Every scope the document names, with the operations that need it. Sorted by name. */
export function scopesIn(
  document: OpenAPIDocument,
  operations: readonly Operation[],
): readonly Scope[] {
  const described = new Map<string, string>()
  for (const scheme of Object.values(document.components.securitySchemes ?? {})) {
    for (const flow of Object.values(isRecord(scheme.flows) ? scheme.flows : {})) {
      const scopes = isRecord(flow) && isRecord(flow.scopes) ? flow.scopes : {}
      for (const [name, description] of Object.entries(scopes)) {
        described.set(name, text(description))
      }
    }
  }
  const names = new Set([...described.keys(), ...operations.flatMap((one) => one.scopes)])
  return [...names].sort().map((name) => ({
    name,
    description: described.get(name) ?? '',
    operations: operations.filter((one) => one.scopes.includes(name)),
  }))
}

/** A route opens when the caller holds every scope it lists. */
export const isOpen = (operation: Operation, granted: ReadonlySet<string>): boolean =>
  operation.scopes.every((scope) => granted.has(scope))

/** The subscription routes, found by their shape: a list, a create and a delivery log. */
export function subscriptionAPIsIn(
  document: OpenAPIDocument,
  operations: readonly Operation[],
): readonly SubscriptionAPI[] {
  const at = (method: string, path: string) =>
    operations.find((one) => one.method === method && one.path === path)
  return Object.keys(document.paths).flatMap((path) => {
    const list = at('GET', path)
    const create = at('POST', path)
    const log = at('GET', `${path}/{subscriptionId}/deliveries`)
    if (list === undefined || create === undefined || log === undefined) return []
    const event = list.parameters.find((parameter) => parameter.name === 'event')
    return [
      {
        id: list.group.replace(/\.subscriptions$/, '') || path,
        path,
        events: textsOf(event?.schema.enum),
        writeScopes: create.scopes,
      },
    ]
  })
}

/** The tenant routes, found by their shape: tenants that have services. */
export function tenantAPIIn(
  document: OpenAPIDocument,
  operations: readonly Operation[],
): TenantAPI | undefined {
  const end = '/{tenantId}/services'
  const create = operations.find((one) => one.method === 'POST' && one.path.endsWith(end))
  const fields = follow(document, create?.body)?.properties
  const scopes = isRecord(fields) && isRecord(fields.scopes) ? fields.scopes : {}
  return create === undefined
    ? undefined
    : {
        path: create.path.slice(0, -end.length),
        grantable: isRecord(scopes.items) ? textsOf(scopes.items.enum) : [],
        writeScopes: create.scopes,
      }
}
