import type { WebhookSubscriptionView } from '@openwizard/http'
import { type ReactElement, type ReactNode, useState } from 'react'
import { CopyButton } from '../../ui/IconButton'
import { reasonOf } from '../connection'
import { Card, Chip, Codes, Fact, Moment, None, Problem } from '../parts'
import { Deliveries } from './Deliveries'
import { SUBSCRIPTION_STATES, SUBSCRIPTION_TONE, type WebhookAPI, wordOf } from './webhook-api'

/** The actions that ask first, with what they do in full. */
const QUESTIONS = {
  pause: {
    text: 'Pause it? Queued deliveries wait. Events published until you resume are not sent.',
    yes: 'Pause',
  },
  rotate: {
    text: 'Replace the signing secret? New deliveries use the new one at once. Queued deliveries keep the old one.',
    yes: 'Replace',
  },
  remove: { text: 'Delete it for good? Queued deliveries will not be sent.', yes: 'Delete' },
} as const
type Question = keyof typeof QUESTIONS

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
  const [question, setQuestion] = useState<Question>()
  const [problem, setProblem] = useState<string>()
  const [isBusy, setBusy] = useState(false)
  const { id, endpoint, status, description, disabledReason } = subscription

  const attempt = async (work: () => Promise<void>) => {
    setBusy(true)
    setProblem(undefined)
    try {
      await work()
    } catch (error) {
      setProblem(reasonOf(error))
    }
    setBusy(false)
    setQuestion(undefined)
  }
  const answers: { readonly [Q in Question]: () => Promise<void> } = {
    pause: async () => onChange(await api.update(id, { status: 'paused' })),
    rotate: async () => {
      const { secret, ...next } = await api.rotate(id)
      onChange(next)
      onSecret(secret)
    },
    remove: async () => {
      await api.remove(id)
      onRemove()
    },
  }
  const ask = (next: Question, label: string) => (
    <button
      type="button"
      className="owd-button"
      disabled={!canWrite}
      onClick={() => setQuestion(next)}
    >
      {label}
    </button>
  )

  const actions =
    question === undefined ? (
      <>
        <button type="button" className="owd-button" disabled={!canWrite} onClick={onEdit}>
          Edit
        </button>
        {status === 'active' ? (
          ask('pause', 'Pause')
        ) : (
          <button
            type="button"
            className="owd-button"
            disabled={!canWrite || isBusy}
            onClick={() =>
              attempt(async () => onChange(await api.update(id, { status: 'active' })))
            }
          >
            Resume
          </button>
        )}
        {ask('rotate', 'Replace secret')}
        {ask('remove', 'Delete')}
      </>
    ) : (
      <>
        <button
          type="button"
          className="owd-button"
          data-main
          disabled={isBusy}
          onClick={() => attempt(answers[question])}
        >
          {QUESTIONS[question].yes}
        </button>
        <button
          type="button"
          className="owd-button"
          disabled={isBusy}
          onClick={() => setQuestion(undefined)}
        >
          Keep it
        </button>
      </>
    )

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
        foot={
          <>
            {question === undefined ? (
              <Problem text={problem} />
            ) : (
              <p className="owd-question" role="alert">
                {QUESTIONS[question].text}
              </p>
            )}
            <div className="owd-buttons">{actions}</div>
          </>
        }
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
