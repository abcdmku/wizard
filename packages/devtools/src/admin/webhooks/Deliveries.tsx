import type { WebhookDeliveryStatus, WebhookDeliveryView } from '@openwizard/http'
import { type ReactElement, useState } from 'react'
import { IconButton } from '../../ui/IconButton'
import { reasonOf } from '../connection'
import { Chip, Moment, Pills, Problem } from '../parts'
import { useLoad } from '../use-load'
import { DELIVERY_STATES, DELIVERY_TONE, LOG_SIZE, type WebhookAPI, wordOf } from './webhook-api'

/** What was sent to one endpoint, what it answered, and a Retry button for what failed. */
export function Deliveries({
  api,
  subscription,
  canRetry,
}: {
  readonly api: WebhookAPI
  readonly subscription: string
  readonly canRetry: boolean
}): ReactElement {
  const [status, setStatus] = useState<WebhookDeliveryStatus | ''>('')
  const [refused, setRefused] = useState<string>()
  const log = useLoad(`${subscription} ${status}`, (signal) =>
    api.deliveries(subscription, status, signal),
  )
  const retry = async (delivery: WebhookDeliveryView) => {
    setRefused(undefined)
    try {
      const queued = await api.retry(subscription, delivery.id)
      log.replace((all) => all.map((one) => (one.id === queued.id ? queued : one)))
    } catch (error) {
      setRefused(reasonOf(error))
    }
  }
  return (
    <section className="owd-deliveries" aria-label="Deliveries">
      <header>
        <h3>Deliveries</h3>
        <Pills
          label="Delivery status"
          options={DELIVERY_STATES}
          value={status}
          onChange={setStatus}
        />
        <IconButton
          icon="refresh"
          label="Refresh the deliveries"
          isDisabled={log.isLoading}
          onPress={log.reload}
        />
      </header>
      <Problem text={refused ?? log.problem} />
      <div className="owd-table">
        {log.data === undefined || log.data.length === 0 ? (
          <p className="owd-empty">
            {log.data !== undefined
              ? status === ''
                ? 'Nothing was sent yet.'
                : 'No delivery has this status.'
              : log.isLoading
                ? 'Loading'
                : 'The deliveries did not load.'}
          </p>
        ) : (
          <table>
            <thead>
              <tr>
                <th scope="col">Status</th>
                <th scope="col">Event</th>
                <th scope="col">Answer</th>
                <th scope="col">Tries</th>
                <th scope="col">Time</th>
                <th aria-label="Action" />
              </tr>
            </thead>
            <tbody>
              {log.data.map((delivery) => (
                <tr key={delivery.id}>
                  <td>
                    <Chip tone={DELIVERY_TONE[delivery.status]}>
                      {wordOf(DELIVERY_STATES, delivery.status)}
                    </Chip>
                  </td>
                  <td>
                    <code title={`webhook-id ${delivery.messageId}`}>{delivery.eventType}</code>
                  </td>
                  <td title={delivery.error}>{answerOf(delivery)}</td>
                  <td>{delivery.attemptCount}</td>
                  <td>
                    <Moment at={delivery.lastAttemptAt ?? delivery.createdAt} />
                  </td>
                  <td>
                    {delivery.status === 'failed' && (
                      <button
                        type="button"
                        className="owd-button"
                        disabled={!canRetry}
                        onClick={() => retry(delivery)}
                      >
                        Retry
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      {log.data !== undefined && log.data.length >= LOG_SIZE && (
        <p className="owd-tail">The newest {LOG_SIZE} deliveries. Filter to find others.</p>
      )}
    </section>
  )
}

const answerOf = ({ responseStatus, error }: WebhookDeliveryView): string =>
  responseStatus === undefined ? (error ?? '') : `HTTP ${responseStatus}`
