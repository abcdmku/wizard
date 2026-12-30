/** How the admin screens call an API, and what they say when it refuses. */
import { useCallback, useEffect, useRef } from 'react'

/** How the admin screens reach an API. @public */
export interface AdminConnection {
  /** Headers of every request, such as `authorization`. A function is called per request. */
  readonly headers?: HeadersInit | (() => HeadersInit | PromiseLike<HeadersInit>)
  /** The fetch to call. Defaults to `globalThis.fetch`. Pass `app.fetch` to test in-process. */
  readonly fetch?: (request: Request) => Promise<Response>
  /** What the paths of the API start with. Defaults to the origin of the page. */
  readonly baseUrl?: string
}

/** One call. It answers with the `data` of the response, or throws an `Error` a reader can use. */
export type Call = (
  method: string,
  path: string,
  options?: { readonly body?: unknown; readonly signal?: AbortSignal },
) => Promise<unknown>

export const isRecord = (value: unknown): value is { readonly [key: string]: unknown } =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

/** `path` below `base`, which may itself be a path or be missing. */
export function urlOf(path: string, base: string | undefined): string {
  if (/^[a-z][a-z\d+.-]*:/i.test(path)) return path
  const joined = `${(base ?? '').replace(/\/+$/, '')}/${path.replace(/^\/+/, '')}`
  const origin = typeof location === 'undefined' ? undefined : location.origin
  return URL.canParse(joined, origin) ? new URL(joined, origin).href : joined
}

/** A stable `call`. It always uses the newest props, so an app may pass functions inline. */
export function useCall(connection: AdminConnection): Call {
  const latest = useRef(connection)
  useEffect(() => {
    latest.current = connection
  })
  return useCallback(async (method, path, { body, signal } = {}) => {
    const { headers: given, fetch: send, baseUrl } = latest.current
    const headers = new Headers(typeof given === 'function' ? await given() : given)
    headers.set('accept', 'application/json')
    if (body !== undefined) headers.set('content-type', 'application/json')
    const request = new Request(urlOf(path, baseUrl), {
      method,
      headers,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
      ...(signal === undefined ? {} : { signal }),
    })
    const response = await (send ?? globalThis.fetch)(request)
    const answer: unknown = await response.json().catch(() => undefined)
    if (!response.ok) throw new Error(refusal(response.status, answer))
    return isRecord(answer) && answer.ok === true ? answer.data : answer
  }, [])
}

/** The reason of an error body, with the scopes the caller would need. */
function refusal(status: number, answer: unknown): string {
  const message =
    isRecord(answer) && typeof answer.message === 'string'
      ? answer.message
      : `the API answered HTTP ${status}`
  const scopes = isRecord(answer) ? textsOf(answer.requiredScopes) : []
  const sentence = `${message.charAt(0).toUpperCase()}${message.slice(1).replace(/\.$/, '')}.`
  return scopes.length === 0 ? sentence : `${sentence} It needs ${scopes.join(' and ')}.`
}

export const textsOf = (value: unknown): readonly string[] =>
  Array.isArray(value) ? value.filter((item) => typeof item === 'string') : []

export const reasonOf = (error: unknown): string =>
  error instanceof Error ? error.message : String(error)
