import type { WebhookSubscriptionView } from '@openwizard/http'
import { type ReactElement, useState } from 'react'
import { Field, Form } from '../actions'
import type { SubscriptionInput } from './webhook-api'

/** Where to send which events. The same form creates a subscription and edits one. */
export function SubscriptionForm({
  subscription,
  events,
  onSave,
  onCancel,
}: {
  /** Absent for a new one. */
  readonly subscription?: WebhookSubscriptionView
  readonly events: readonly string[]
  readonly onSave: (input: SubscriptionInput) => Promise<unknown>
  readonly onCancel: () => void
}): ReactElement {
  const [endpoint, setEndpoint] = useState(subscription?.endpoint ?? '')
  const [description, setDescription] = useState(subscription?.description ?? '')
  const [chosen, setChosen] = useState<readonly string[]>(subscription?.events ?? [])
  // An event the API no longer declares stays visible, so a reader can take it out.
  const all = [...new Set([...events, ...chosen])]

  const save = () => {
    const input = changes(subscription, { endpoint: endpoint.trim(), events: chosen, description })
    if (chosen.length === 0) throw new Error('Choose at least one event.')
    return Object.keys(input).length === 0 ? onCancel() : onSave(input)
  }

  return (
    <Form
      title={subscription === undefined ? 'New subscription' : 'Edit the subscription'}
      submit={subscription === undefined ? 'Create' : 'Save'}
      onSave={save}
      onCancel={onCancel}
    >
      <Field
        label="Endpoint"
        help="A public HTTPS address. It receives a signed POST for each event."
        type="url"
        required
        placeholder="https://hooks.example.com/orders"
        value={endpoint}
        onChange={setEndpoint}
      />
      <Field
        label="Description"
        maxLength={256}
        placeholder="Optional"
        value={description}
        onChange={setDescription}
      />
      <fieldset>
        <legend>Events</legend>
        <label className="owd-check">
          <input
            type="checkbox"
            checked={chosen.length === all.length && all.length > 0}
            onChange={(event) => setChosen(event.target.checked ? all : [])}
          />
          All events
        </label>
        {all.map((name) => (
          <label key={name} className="owd-check">
            <input
              type="checkbox"
              checked={chosen.includes(name)}
              onChange={(event) =>
                setChosen(
                  all.filter((one) => (one === name ? event.target.checked : chosen.includes(one))),
                )
              }
            />
            <code>{name}</code>
          </label>
        ))}
      </fieldset>
    </Form>
  )
}

/** Only what differs, so an edit cannot undo a change someone else made to another field. */
function changes(
  old: WebhookSubscriptionView | undefined,
  next: {
    readonly endpoint: string
    readonly events: readonly string[]
    readonly description: string
  },
): SubscriptionInput {
  const description = next.description.trim()
  const isSameEvents =
    old?.events.length === next.events.length &&
    next.events.every((one) => old.events.includes(one))
  return {
    ...(next.endpoint === old?.endpoint ? {} : { endpoint: next.endpoint }),
    ...(isSameEvents ? {} : { events: next.events }),
    ...(description === (old?.description ?? '')
      ? {}
      : { description: description === '' ? null : description }),
  }
}
