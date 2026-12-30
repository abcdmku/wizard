import { apiOperation } from './api-openapi'
import { securityScheme } from './auth'
import { createSchemaRegistry, refTo } from './json-schema'
import { envelope, errorResponses, jsonBody, jsonResponse, pathParameter } from './openapi-common'
import type { JSONSchema, OpenAPIContribution, OpenAPIOperation } from './openapi-types'
import { NAME_LENGTH, TENANT_ID } from './tenant-body'
import { isRead, type TenantAPI, type TenantRoute } from './tenant-routes'
import type { TenantOperation } from './tenant-types'

type DocumentedAPI = Pick<TenantAPI<unknown>, 'auth' | 'scopes' | 'grantable'>

/** What an operation says, takes and answers. The last two are component names. */
const OPERATIONS: {
  readonly [K in TenantOperation]: readonly [summary: string, answer: string, body?: string]
} = {
  'tenant:list': ['List tenants', 'TenantList'],
  'tenant:create': ['Create a tenant', 'Tenant', 'TenantInput'],
  'tenant:read': ['Get a tenant', 'Tenant'],
  'tenant:update': ['Rename, suspend or resume a tenant', 'Tenant', 'TenantPatch'],
  'service:list': ['List the services of a tenant', 'TenantServiceList'],
  'service:create': ['Add a service to a tenant', 'TenantService', 'TenantServiceInput'],
  'service:read': ['Get a service', 'TenantService'],
  'service:update': [
    'Rename a service, change its scopes, suspend or resume it',
    'TenantService',
    'TenantServicePatch',
  ],
  'key:list': ['List the keys of a service', 'TenantKeyList'],
  'key:create': ['Issue a key for a service', 'TenantKeyWithSecret', 'TenantKeyInput'],
  'key:revoke': ['Revoke a key', 'TenantKey'],
}
const PARAMETERS: { readonly [name: string]: string } = {
  tenantId: 'Tenant id.',
  serviceId: 'Service id.',
  keyId: 'Key id.',
}

/** The documented operation of one management route, grouped as `tenants`. */
export function tenantOperation(api: DocumentedAPI, route: TenantRoute): OpenAPIOperation {
  const [summary, answer, body] = OPERATIONS[route.operation]
  const parameters = Object.entries(PARAMETERS)
    .filter(([name]) => route.suffix.includes(`:${name}`))
    .map(([name, description]) => pathParameter(name, description))
  return apiOperation(
    { id: 'tenants', provider: api.auth },
    route.name,
    isRead(route.operation) ? api.scopes.read : api.scopes.write,
    {
      summary,
      description:
        route.operation === 'key:create'
          ? 'Answers with the key once. Only its hash is stored.'
          : route.operation === 'key:revoke'
            ? 'The key stops working at once, for good. It stays in the list.'
            : `${summary}.`,
      ...(parameters.length === 0 ? {} : { parameters }),
      ...(body === undefined ? {} : { requestBody: jsonBody(body) }),
      responses: {
        [route.operation.endsWith(':create') ? 201 : 200]: jsonResponse(
          'The request succeeded.',
          `${answer}Response`,
        ),
        ...errorResponses({
          401: 'Authentication failed.',
          403: 'The caller lacks a required scope.',
          500: 'The tenant API failed.',
          ...(body === undefined
            ? {}
            : {
                400: 'The body or a scope in it is invalid.',
                413: 'The body exceeds the size limit.',
                415: 'The body is not JSON.',
              }),
          ...(parameters.length === 0 ? {} : { 404: 'No such tenant, service or key.' }),
          ...(route.operation === 'tenant:create' ? { 409: 'The id is taken.' } : {}),
        }),
      },
    },
  )
}

const STATUS = { type: 'string', enum: ['active', 'suspended'] }
const TIME = { type: 'integer', description: 'Unix milliseconds.' }
const NAME = { type: 'string', minLength: 1, maxLength: NAME_LENGTH }

/** Named schemas, the security scheme and the tag of the management routes. */
export function tenantComponents(api: DocumentedAPI): OpenAPIContribution {
  const registry = createSchemaRegistry()
  const add = (name: string, description: string, required: readonly string[], fields: Fields) =>
    registry.ref(name, { type: 'object', description, required, properties: fields })
  const input = (name: string, required: readonly string[], fields: Fields) =>
    registry.ref(name, {
      type: 'object',
      additionalProperties: false,
      ...(required.length === 0 ? {} : { required }),
      ...(name.endsWith('Patch') ? { minProperties: 1 } : {}),
      properties: fields,
    })
  const scopes = {
    type: 'array',
    minItems: 1,
    uniqueItems: true,
    items: { type: 'string', enum: api.grantable },
  }
  const id = { type: 'string' }
  const times = { createdAt: TIME, updatedAt: TIME }
  const tenant = { id, name: NAME, status: STATUS, ...times }
  const service = {
    id,
    tenantId: id,
    name: NAME,
    scopes: { type: 'array', items: { type: 'string' } },
    status: STATUS,
    ...times,
  }
  const key = {
    id,
    tenantId: id,
    serviceId: id,
    hint: { type: 'string', description: 'The last four characters of the key.' },
    createdAt: TIME,
    expiresAt: TIME,
    lastUsedAt: { ...TIME, description: 'Unix milliseconds, stored at most once a minute.' },
    revokedAt: TIME,
  }
  const keyRequired = ['id', 'tenantId', 'serviceId', 'hint', 'createdAt']
  add('Tenant', 'One customer, team or partner.', Object.keys(tenant), tenant)
  add('TenantService', 'One system that calls the API.', Object.keys(service), service)
  add('TenantKey', 'A key of a service, without the key itself.', keyRequired, key)
  add(
    'TenantKeyWithSecret',
    'A key of a service. Store `key` now. It is not shown again.',
    [...keyRequired, 'key'],
    { ...key, key: { type: 'string' } },
  )
  input('TenantInput', ['name'], {
    id: {
      type: 'string',
      pattern: TENANT_ID,
      description: 'The tenantId your runs carry. Generated when absent. It cannot change.',
    },
    name: NAME,
  })
  input('TenantPatch', [], { name: NAME, status: STATUS })
  input('TenantServiceInput', ['name', 'scopes'], { name: NAME, scopes })
  input('TenantServicePatch', [], { name: NAME, scopes, status: STATUS })
  input('TenantKeyInput', [], {
    expiresAt: { ...TIME, description: 'Unix milliseconds. Absent for a key that never expires.' },
  })
  for (const name of ['Tenant', 'TenantService', 'TenantKey']) {
    registry.ref(
      `${name}ListResponse`,
      envelope('The request succeeded.', { type: 'array', items: refTo(name) }),
    )
  }
  for (const name of ['Tenant', 'TenantService', 'TenantKey', 'TenantKeyWithSecret']) {
    registry.ref(`${name}Response`, envelope('The request succeeded.', refTo(name)))
  }
  const described = Object.fromEntries([
    ...api.scopes.read.map((scope) => [scope, 'Read every tenant, its services and its keys.']),
    ...api.scopes.write.map((scope) => [scope, 'Create and change tenants, and issue keys.']),
  ])
  return {
    schemas: registry.schemas,
    securitySchemes: { [api.auth.documentation.schemeName]: securityScheme(api.auth, described) },
    webhooks: {},
    tags: [{ name: 'tenants', description: 'Who may call this API, and with which scopes.' }],
  }
}

type Fields = { readonly [name: string]: JSONSchema }
