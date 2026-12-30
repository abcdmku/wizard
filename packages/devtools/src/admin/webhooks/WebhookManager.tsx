/** `<WebhookManager>`: the subscriptions of the signed-in tenant, and what was sent to each. */
import type { WebhookSubscriptionStatus, WebhookSubscriptionView } from '@openwizard/http'
import { type CSSProperties, type ReactElement, type ReactNode, useMemo, useState } from 'react'
import type { DevtoolsTheme } from '../../types'
import { CopyButton, IconButton } from '../../ui/IconButton'
import { Root } from '../../ui/Root'
import { type AdminConnection, useCall } from '../connection'
import { Chip, Choice, Pills, Problem, Row, Screen, Split } from '../parts'
import { useLoad } from '../use-load'
import { SubscriptionDetail } from './SubscriptionDetail'
import { SubscriptionForm } from './SubscriptionForm'
import {
  SUBSCRIPTION_STATES,
  SUBSCRIPTION_TONE,
  type SubscriptionInput,
  webhookAPI,
  wordOf,
} from './webhook-api'

/** `<WebhookManager>` props. The API decides whose subscriptions these are, from `headers`. @public */
export interface WebhookManagerProps extends AdminConnection {
  /** Where the management routes are, such as `/subscriptions/orders`. */
  readonly path: string
  /** The public event names a reader can subscribe to. */
  readonly events: readonly string[]
  /** `false` disables every button that changes something. Default `true`. */
  readonly canWrite?: boolean
  readonly theme?: DevtoolsTheme
  readonly className?: string
  readonly style?: CSSProperties
}

/**
 * Manage the webhooks of `createWebhookSubscriptions`: create a subscription, change its endpoint
 * and events, pause or delete it, replace its secret, read its deliveries and retry failed ones.
 * @public
 */
export function WebhookManager(props: WebhookManagerProps): ReactElement {
  return (
    <Root part="owd-admin" theme={props.theme} className={props.className} style={props.style}>
      <WebhookScreen {...props} key={props.path} />
    </Root>
  )
}

/** What the right side shows. `undefined` is the first subscription. */
type Open =
  | { readonly at: 'detail' | 'edit'; readonly id: string }
  | { readonly at: 'new' }
  | undefined

export function WebhookScreen({
  path,
  events,
  canWrite = true,
  filters,
  ...connection
}: WebhookManagerProps & {
  /** What stands before the filters, such as the choice between two APIs. */
  readonly filters?: ReactNode
}): ReactElement {
  const call = useCall(connection)
  const api = useMemo(() => webhookAPI(call, path), [call, path])
  const [event, setEvent] = useState('')
  const [status, setStatus] = useState<WebhookSubscriptionStatus | ''>('')
  const [open, setOpen] = useState<Open>()
  const [secret, setSecret] = useState<{ readonly id: string; readonly value: string }>()
  const list = useLoad(`${event} ${status}`, (signal) => api.list({ event, status }, signal))
  const shown = list.data ?? []
  const selected =
    open?.at === 'new' ? undefined : (shown.find((one) => one.id === open?.id) ?? shown[0])

  const show = (id: string) => setOpen({ at: 'detail', id })
  const put = (next: WebhookSubscriptionView) =>
    list.replace((all) =>
      all.some((one) => one.id === next.id)
        ? all.map((one) => (one.id === next.id ? next : one))
        : [next, ...all],
    )
  const create = async (input: SubscriptionInput) => {
    const { secret: value, ...next } = await api.create(input)
    put(next)
    show(next.id)
    setSecret({ id: next.id, value })
  }

  return (
    <Screen
      title="Webhooks"
      about="Each endpoint receives the events it subscribed to, as signed requests."
      action={
        <button
          type="button"
          className="owd-button"
          data-main
          disabled={!canWrite}
          onClick={() => setOpen({ at: 'new' })}
        >
          New subscription
        </button>
      }
    >
      <div className="owd-filters">
        {filters}
        <Choice
          label="Event"
          all="All events"
          options={events.map((name) => [name, name])}
          value={event}
          onChange={setEvent}
        />
        <Pills label="Status" options={SUBSCRIPTION_STATES} value={status} onChange={setStatus} />
        <span className="owd-total">{list.data && count(shown.length, 'subscription')}</span>
        <IconButton
          icon="refresh"
          label="Refresh the subscriptions"
          isDisabled={list.isLoading}
          onPress={list.reload}
        />
      </div>
      <Problem text={list.problem} />
      <Split
        label="Webhook subscriptions"
        back={{
          label: 'All subscriptions',
          isPicked: open !== undefined,
          onPress: () => setOpen(undefined),
        }}
        list={
          <ul className="owd-list">
            {shown.map((one) => (
              <li key={one.id}>
                <Row
                  title={one.endpoint.replace(/^https:\/\//, '')}
                  about={one.description ?? count(one.events.length, 'event')}
                  end={
                    <Chip tone={SUBSCRIPTION_TONE[one.status]}>
                      {wordOf(SUBSCRIPTION_STATES, one.status)}
                    </Chip>
                  }
                  isSelected={one.id === selected?.id}
                  onPress={() => show(one.id)}
                />
              </li>
            ))}
            {shown.length === 0 && (
              <li className="owd-empty">
                {list.isLoading
                  ? 'Loading'
                  : list.problem !== undefined
                    ? 'The subscriptions did not load.'
                    : event === '' && status === ''
                      ? 'There are no subscriptions yet.'
                      : 'No subscription matches.'}
              </li>
            )}
          </ul>
        }
      >
        {open?.at === 'new' ? (
          <SubscriptionForm events={events} onSave={create} onCancel={() => setOpen(undefined)} />
        ) : selected === undefined ? null : open?.at === 'edit' ? (
          <SubscriptionForm
            key={selected.id}
            subscription={selected}
            events={events}
            onSave={async (input) => {
              put(await api.update(selected.id, input))
              show(selected.id)
            }}
            onCancel={() => show(selected.id)}
          />
        ) : (
          <SubscriptionDetail
            key={selected.id}
            subscription={selected}
            api={api}
            canWrite={canWrite}
            onEdit={() => setOpen({ at: 'edit', id: selected.id })}
            onChange={put}
            onSecret={(value) => setSecret({ id: selected.id, value })}
            onRemove={() => {
              list.replace((all) => all.filter((one) => one.id !== selected.id))
              setOpen(undefined)
            }}
          >
            {secret?.id === selected.id && (
              <section className="owd-secret" aria-label="Signing secret">
                <p>
                  <strong>Copy the signing secret now.</strong> It is not shown again.
                </p>
                <div className="owd-secret-value">
                  <code>{secret.value}</code>
                  <CopyButton label="Copy the signing secret" text={() => secret.value} />
                </div>
                <button type="button" className="owd-button" onClick={() => setSecret(undefined)}>
                  I stored it
                </button>
              </section>
            )}
          </SubscriptionDetail>
        )}
      </Split>
    </Screen>
  )
}

const count = (many: number, what: string) => `${many} ${what}${many === 1 ? '' : 's'}`
