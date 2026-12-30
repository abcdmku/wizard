import type { WebhookSubscriptionView } from '@openwizard/http'
import type { ReactElement, ReactNode } from 'react'
import { CopyButton } from '../../ui/IconButton'
import { type Action, Actions } from '../actions'
import { Card, Chip, Codes, Fact, Moment, None } from '../parts'
import { Deliveries } from './Deliveries'
import { SUBSCRIPTION_STATES, SUBSCRIPTION_TONE, type WebhookAPI, wordOf } from './webhook-api'

export function SubscriptionDetail({
  subscription,
  api,
  canWrite,
  onEdit,
  onChange,
  onSecret,
  onRemove,
  children,
}: {
  readonly subscription: WebhookSubscriptionView
  readonly api: WebhookAPI
  readonly canWrite: boolean
  readonly onEdit: () => void
  readonly onChange: (next: WebhookSubscriptionView) => void
  readonly onSecret: (secret: string) => void
  readonly onRemove: () => void
  /** What the reader must see before the rest. */
  readonly children: ReactNode
}): ReactElement {
  const { id, endpoint, status, description, disabledReason } = subscription
  const actions: readonly Action[] = [
    { label: 'Edit', run: onEdit },
    status === 'active'
      ? {
          label: 'Pause',
          run: async () => onChange(await api.update(id, { status: 'paused' })),
          question: {
            text: 'Pause it? Queued deliveries wait. Events published until you resume are not sent.',
            yes: 'Pause',
          },
        }
      : {
          label: 'Resume',
          run: async () => onChange(await api.update(id, { status: 'active' })),
        },
    {
      label: 'Replace secret',
      run: async () => {
        const { secret, ...next } = await api.rotate(id)
        onChange(next)
        onSecret(secret)
      },
      question: {
        text: 'Replace the signing secret? New deliveries use the new one at once. Queued deliveries keep the old one.',
        yes: 'Replace',
      },
    },
    {
      label: 'Delete',
      run: async () => {
        await api.remove(id)
        onRemove()
      },
      question: { text: 'Delete it for good? Queued deliveries will not be sent.', yes: 'Delete' },
    },
  ]

  return (
    <article className="owd-detail" aria-label={endpoint}>
      {children}
      <Card
        title={
          <>
            <h3 title={endpoint}>{endpoint}</h3>
            <CopyButton label="Copy the endpoint" text={() => endpoint} />
          </>
        }
        end={<Chip tone={SUBSCRIPTION_TONE[status]}>{wordOf(SUBSCRIPTION_STATES, status)}</Chip>}
        foot={<Actions actions={actions.map((action) => ({ ...action, isDisabled: !canWrite }))} />}
      >
        <dl className="owd-facts">
          <Fact name="Events">
            <Codes items={subscription.events} empty="None" />
          </Fact>
          <Fact name="Description">{description ?? <None text="None" />}</Fact>
          {status === 'disabled' && (
            <Fact name="Disabled">{sentence(disabledReason)}Resume it to send again.</Fact>
          )}
          <Fact name="Id">
            <code>{id}</code>
          </Fact>
          <Fact name="Created">
            <Moment at={subscription.createdAt} />
          </Fact>
          <Fact name="Changed">
            <Moment at={subscription.updatedAt} />
          </Fact>
        </dl>
      </Card>
      {/* The worker fails a delivery of a disabled subscription at once. */}
      <Deliveries api={api} subscription={id} canRetry={canWrite && status !== 'disabled'} />
    </article>
  )
}

const sentence = (reason: string | undefined) =>
  reason === undefined ? '' : `${reason.charAt(0).toUpperCase()}${reason.slice(1)}. `
