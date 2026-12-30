import { isRecord } from './json-schema'
import type { TenantStatus } from './tenant-types'

/** A request the tenant API rejects with a 400 and `code`. */
export class TenantInputError extends Error {
  constructor(
    readonly code: string,
    message: string,
  ) {
    super(message)
  }
}

export const TENANT_ID = '^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$'
export const NAME_LENGTH = 100

/** The body of `POST <base>`. */
export function tenantInput(input: unknown): { readonly id?: string; readonly name: string } {
  const { id, name } = recordOf(input, ['id', 'name'])
  if (id !== undefined && (typeof id !== 'string' || !new RegExp(TENANT_ID).test(id)))
    invalid('id must be up to 64 letters, digits, dots, dashes or underscores')
  return { ...(id === undefined ? {} : { id }), name: nameOf(name) }
}

/** The body of `PATCH <base>/:tenantId`. */
export function tenantPatch(input: unknown): {
  readonly name?: string
  readonly status?: TenantStatus
} {
  return patchOf(changed(recordOf(input, ['name', 'status'])))
}

/** The body of `POST <base>/:tenantId/services`. */
export function serviceInput(
  input: unknown,
  grantable: readonly string[],
): { readonly name: string; readonly scopes: readonly string[] } {
  const { name, scopes } = recordOf(input, ['name', 'scopes'])
  return { name: nameOf(name), scopes: scopesOf(scopes, grantable) }
}

/** The body of `PATCH <base>/:tenantId/services/:serviceId`. */
export function servicePatch(
  input: unknown,
  grantable: readonly string[],
): ReturnType<typeof tenantPatch> & { readonly scopes?: readonly string[] } {
  const { scopes, ...rest } = changed(recordOf(input, ['name', 'scopes', 'status']))
  return {
    ...patchOf(rest),
    ...(scopes === undefined ? {} : { scopes: scopesOf(scopes, grantable) }),
  }
}

/** The body of `POST <service>/keys`. Without `expiresAt` the key works until it is revoked. */
export function keyInput(input: unknown, now: number): { readonly expiresAt?: number } {
  const { expiresAt } = recordOf(input, ['expiresAt'])
  if (expiresAt === undefined) return {}
  return typeof expiresAt === 'number' && Number.isSafeInteger(expiresAt) && expiresAt > now
    ? { expiresAt }
    : invalid('expiresAt must be a time in the future, in Unix milliseconds')
}

function patchOf({ name, status }: Readonly<Record<string, unknown>>): {
  readonly name?: string
  readonly status?: TenantStatus
} {
  if (status !== undefined && status !== 'active' && status !== 'suspended')
    return invalid("status must be 'active' or 'suspended'")
  return {
    ...(name === undefined ? {} : { name: nameOf(name) }),
    ...(status === undefined ? {} : { status }),
  }
}

function nameOf(value: unknown): string {
  const name = typeof value === 'string' ? value.trim() : ''
  return name.length > 0 && name.length <= NAME_LENGTH
    ? name
    : invalid(`name must have 1 to ${NAME_LENGTH} characters`)
}

function scopesOf(value: unknown, grantable: readonly string[]): readonly string[] {
  if (
    !Array.isArray(value) ||
    value.length === 0 ||
    !value.every((scope) => typeof scope === 'string')
  )
    return invalid('scopes must be a non-empty array of scope names')
  const unknown = value.find((scope) => !grantable.includes(scope))
  if (unknown !== undefined)
    throw new TenantInputError(
      'TENANT_SCOPE_NOT_GRANTABLE',
      `a service cannot be given the scope '${unknown}'`,
    )
  return grantable.filter((scope) => value.includes(scope))
}

function recordOf(input: unknown, allowed: readonly string[]): Readonly<Record<string, unknown>> {
  if (!isRecord(input)) return invalid('request body must be an object')
  const extra = Object.keys(input).find((key) => !allowed.includes(key))
  return extra === undefined ? input : invalid(`unknown field '${extra}'`)
}

function changed(input: Readonly<Record<string, unknown>>): Readonly<Record<string, unknown>> {
  return Object.keys(input).length === 0 ? invalid('update body must change a field') : input
}

function invalid(message: string): never {
  throw new TenantInputError('TENANT_INVALID_BODY', message)
}
