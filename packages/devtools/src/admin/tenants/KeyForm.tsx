import type { TenantService } from '@openwizard/http'
import { type ReactElement, useId, useState } from 'react'
import { CopyButton } from '../../ui/IconButton'
import { Actions, Form } from '../actions'
import { isOpen, type Operation } from '../api-document'
import { curlOf } from '../endpoints/curl'
import { Card, Moment } from '../parts'
import type { NewKey, TenantClient } from './tenant-api'

const DAY = 86_400_000
const LIFETIMES = [
  [30, '30 days'],
  [90, '90 days'],
  [365, '1 year'],
  [0, 'Until it is revoked'],
] as const

/** Issue a key, show it once, and see whether the service has used it. */
export function KeyForm({
  service,
  api,
  operations,
  baseUrl,
  onDone,
}: {
  readonly service: TenantService
  readonly api: TenantClient
  readonly operations: readonly Operation[]
  readonly baseUrl: string | undefined
  readonly onDone: () => void
}): ReactElement {
  const id = useId()
  const [days, setDays] = useState(90)
  const [issued, setIssued] = useState<NewKey>()
  if (issued !== undefined)
    return (
      <FirstRequest
        issued={issued}
        service={service}
        api={api}
        operation={exampleOf(operations, service)}
        baseUrl={baseUrl}
        onDone={onDone}
      />
    )
  return (
    <Form
      title={`Key for ${service.name}`}
      submit="Issue the key"
      cancel="Later"
      onSave={async () => {
        setIssued(await api.createKey(service, days === 0 ? undefined : Date.now() + days * DAY))
      }}
      onCancel={onDone}
    >
      <label htmlFor={id}>It works for</label>
      <select
        id={id}
        className="owd-select"
        aria-describedby={`${id}-help`}
        value={days}
        onChange={(event) => setDays(Number(event.target.value))}
      >
        {LIFETIMES.map(([value, words]) => (
          <option key={value} value={value}>
            {words}
          </option>
        ))}
      </select>
      <p id={`${id}-help`}>
        To replace a key, issue a second one, give it to the service, then revoke the first.
      </p>
    </Form>
  )
}

function FirstRequest({
  issued,
  service,
  api,
  operation,
  baseUrl,
  onDone,
}: {
  readonly issued: NewKey
  readonly service: TenantService
  readonly api: TenantClient
  readonly operation: Operation | undefined
  readonly baseUrl: string | undefined
  readonly onDone: () => void
}): ReactElement {
  const [usedAt, setUsedAt] = useState<number>()
  const [isChecked, setChecked] = useState(false)
  const check = async () => {
    const keys = await api.keys(service)
    setUsedAt(keys.find((one) => one.id === issued.id)?.lastUsedAt)
    setChecked(true)
  }
  const curl = operation && curlOf(operation, baseUrl)
  return (
    <div className="owd-detail">
      <section className="owd-secret" aria-label="New key">
        <p>
          <strong>Copy the key now.</strong> It is not shown again.
        </p>
        <div className="owd-secret-value">
          <code>{issued.key}</code>
          <CopyButton label="Copy the key" text={() => issued.key} />
        </div>
      </section>
      <Card
        title={<h3>First request</h3>}
        foot={
          <Actions
            actions={[
              { label: 'I stored the key', isMain: true, run: onDone },
              { label: 'Check for a request', run: check },
            ]}
          />
        }
      >
        <p>
          {service.name} sends the key as a bearer token.
          {curl && ' Try it with your key in place of {token}:'}
        </p>
        {curl && (
          <div className="owd-path">
            <code>{curl}</code>
            <CopyButton label="Copy the request" text={() => curl} />
          </div>
        )}
        <p role="status" data-tone={usedAt === undefined ? undefined : 'done'}>
          {usedAt !== undefined ? (
            <>
              The key works. It was used at <Moment at={usedAt} />.
            </>
          ) : isChecked ? (
            'No request with this key yet.'
          ) : null}
        </p>
      </Card>
    </div>
  )
}

/** A route that changes nothing, if the scopes open one. */
function exampleOf(operations: readonly Operation[], service: TenantService) {
  const open = operations.filter((one) => isOpen(one, new Set(service.scopes)))
  return open.find((one) => one.method === 'GET') ?? open[0]
}
