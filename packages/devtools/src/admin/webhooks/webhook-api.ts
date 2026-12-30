/** The eight management routes of `createWebhookSubscriptions`, as functions. */
import type {
  WebhookDeliveryStatus,
  WebhookDeliveryView,
  WebhookSubscriptionStatus,
  WebhookSubscriptionView,
} from '@openwizard/http'
import type { Call } from '../connection'
import type { Tone } from '../parts'

export type WithSecret = WebhookSubscriptionView & { readonly secret: string }

/** What a reader can set. `null` removes the description. */
export interface SubscriptionInput {
  readonly endpoint?: string
  readonly events?: readonly string[]
  readonly description?: string | null
  readonly status?: 'active' | 'paused'
}

/** How many deliveries the log shows. The route answers with the newest ones. */
export const LOG_SIZE = 50

export function webhookAPI(call: Call, path: string) {
  const at = (id: string, rest = '') => `${path}/${encodeURIComponent(id)}${rest}`
  const query = (fields: Readonly<Record<string, string>>) => {
    const search = new URLSearchParams(Object.entries(fields).filter(([, value]) => value !== ''))
    return search.size === 0 ? '' : `?${search}`
  }
  // The routes and these types come from one package, and an error status throws in `call`.
  const ask = <T>(...request: Parameters<Call>) => call(...request) as Promise<T>
  return {
    list: (filter: { event: string; status: string }, signal: AbortSignal) =>
      ask<readonly WebhookSubscriptionView[]>('GET', `${path}${query(filter)}`, { signal }),
    create: (body: SubscriptionInput) => ask<WithSecret>('POST', path, { body }),
    update: (id: string, body: SubscriptionInput) =>
      ask<WebhookSubscriptionView>('PATCH', at(id), { body }),
    remove: (id: string) => ask<undefined>('DELETE', at(id)),
    rotate: (id: string) => ask<WithSecret>('POST', at(id, '/secret')),
    deliveries: (id: string, status: string, signal: AbortSignal) =>
      ask<readonly WebhookDeliveryView[]>(
        'GET',
        at(id, `/deliveries${query({ status, limit: String(LOG_SIZE) })}`),
        { signal },
      ),
    retry: (id: string, delivery: string) =>
      ask<WebhookDeliveryView>('POST', at(id, `/deliveries/${encodeURIComponent(delivery)}/retry`)),
  }
}

export type WebhookAPI = ReturnType<typeof webhookAPI>

export const SUBSCRIPTION_STATES: readonly (readonly [WebhookSubscriptionStatus, string])[] = [
  ['active', 'Active'],
  ['paused', 'Paused'],
  ['disabled', 'Disabled'],
]
export const DELIVERY_STATES: readonly (readonly [WebhookDeliveryStatus, string])[] = [
  ['queued', 'Queued'],
  ['delivering', 'Sending'],
  ['succeeded', 'Delivered'],
  ['failed', 'Failed'],
]

export const SUBSCRIPTION_TONE: { readonly [S in WebhookSubscriptionStatus]: Tone } = {
  active: 'done',
  paused: 'waiting',
  disabled: 'failed',
}
export const DELIVERY_TONE: { readonly [S in WebhookDeliveryStatus]: Tone } = {
  queued: 'waiting',
  delivering: 'running',
  succeeded: 'done',
  failed: 'failed',
}

export const wordOf = <S extends string>(
  states: readonly (readonly [S, string])[],
  state: S,
): string => states.find(([one]) => one === state)?.[1] ?? state
