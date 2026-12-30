import type { WebhookSubscriptionView } from '@openwizard/http'
import { type FormEvent, type ReactElement, useId, useState } from 'react'
import { reasonOf } from '../connection'
import { Card, Problem } from '../parts'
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
  const id = useId()
  const [endpoint, setEndpoint] = useState(subscription?.endpoint ?? '')
  const [description, setDescription] = useState(subscription?.description ?? '')
  const [chosen, setChosen] = useState<readonly string[]>(subscription?.events ?? [])
  const [problem, setProblem] = useState<string>()
  const [isSaving, setSaving] = useState(false)
  // An event the API no longer declares stays visible, so a reader can take it out.
  const all = [...new Set([...events, ...chosen])]

  const save = async (submitted: FormEvent) => {
    submitted.preventDefault()
    const input = changes(subscription, { endpoint: endpoint.trim(), events: chosen, description })
    if (chosen.length === 0) return setProblem('Choose at least one event.')
    if (Object.keys(input).length === 0) return onCancel()
    setSaving(true)
    setProblem(undefined)
    try {
      await onSave(input)
    } catch (error) {
      setProblem(reasonOf(error))
      setSaving(false)
    }
  }

  return (
    <form className="owd-form" onSubmit={save} aria-labelledby={`${id}-title`}>
      <Card
        title={
          <h3 id={`${id}-title`}>
            {subscription === undefined ? 'New subscription' : 'Edit the subscription'}
          </h3>
        }
        foot={
          <>
            <Problem text={problem} />
            <div className="owd-buttons">
              <button type="submit" className="owd-button" data-main disabled={isSaving}>
                {subscription === undefined ? 'Create' : 'Save'}
              </button>
              <button type="button" className="owd-button" onClick={onCancel}>
                Cancel
              </button>
            </div>
          </>
        }
      >
        <label htmlFor={`${id}-endpoint`}>Endpoint</label>
        <input
          id={`${id}-endpoint`}
          type="url"
          required
          placeholder="https://hooks.example.com/orders"
          aria-describedby={`${id}-endpoint-help`}
          value={endpoint}
          onChange={(event) => setEndpoint(event.target.value)}
        />
        <p id={`${id}-endpoint-help`}>
          A public HTTPS address. It receives a signed POST for each event.
        </p>
        <label htmlFor={`${id}-description`}>Description</label>
        <input
          id={`${id}-description`}
          type="text"
          maxLength={256}
          placeholder="Optional"
          value={description}
          onChange={(event) => setDescription(event.target.value)}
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
                    all.filter((one) =>
                      one === name ? event.target.checked : chosen.includes(one),
                    ),
                  )
                }
              />
              <code>{name}</code>
            </label>
          ))}
        </fieldset>
      </Card>
    </form>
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
