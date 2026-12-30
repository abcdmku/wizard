/** From nothing to a system that calls the API: a tenant, its service, and the first key. */
import type { Tenant, TenantService } from '@openwizard/http'
import { type ReactElement, useState } from 'react'
import { Icon } from '../../ui/Icon'
import { Field, Form } from '../actions'
import type { Operation, Scope } from '../api-document'
import { Screen, Split } from '../parts'
import { KeyForm } from './KeyForm'
import { ServiceForm } from './ServiceForm'
import type { TenantClient } from './tenant-api'

/** Where to begin. The parts that exist are ticked. */
export interface Start {
  readonly tenant?: Tenant
  readonly service?: TenantService
}

export function Onboarding({
  start,
  api,
  scopes,
  operations,
  baseUrl,
  onTenant,
  onLeave,
}: {
  readonly start: Start
  readonly api: TenantClient
  readonly scopes: readonly Scope[]
  readonly operations: readonly Operation[]
  readonly baseUrl: string | undefined
  readonly onTenant: (tenant: Tenant) => void
  /** With the tenant, once there is one. */
  readonly onLeave: (tenant: Tenant | undefined) => void
}): ReactElement {
  const [tenant, setTenant] = useState(start.tenant)
  const [service, setService] = useState(start.service)
  const leave = () => onLeave(tenant)
  const now = tenant === undefined ? 0 : service === undefined ? 1 : 2
  return (
    <Screen
      title={
        start.service !== undefined
          ? `New key for ${start.service.name}`
          : start.tenant !== undefined
            ? `Add a service to ${start.tenant.name}`
            : 'Onboard a tenant'
      }
      about="Each step is saved when you finish it, so you can leave and go on later."
    >
      <Split
        label="Steps"
        list={
          <ol className="owd-list">
            {(
              [
                ['Tenant', tenant?.name ?? 'Who it is for'],
                ['Service', service?.name ?? 'The system that calls, and its scopes'],
                ['Key', 'How it signs in'],
              ] as const
            ).map(([name, about], index) => (
              <li
                key={name}
                className="owd-item"
                aria-current={index === now ? 'step' : undefined}
                data-tone={index < now ? 'done' : undefined}
              >
                {index < now ? (
                  <Icon name="check" />
                ) : (
                  <span className="owd-ordinal">{index + 1}</span>
                )}
                <span className="owd-lines">
                  <strong>{name}</strong>
                  <small>{about}</small>
                </span>
              </li>
            ))}
          </ol>
        }
      >
        {tenant === undefined ? (
          <TenantForm
            api={api}
            onSave={(next) => {
              setTenant(next)
              onTenant(next)
            }}
            onCancel={leave}
          />
        ) : service === undefined ? (
          <ServiceForm
            scopes={scopes}
            operations={operations}
            cancel={start.tenant === undefined ? 'Later' : 'Cancel'}
            onSave={async (input) => setService(await api.createService(tenant.id, input))}
            onCancel={leave}
          />
        ) : (
          <KeyForm
            service={service}
            api={api}
            operations={operations}
            baseUrl={baseUrl}
            onDone={leave}
          />
        )}
      </Split>
    </Screen>
  )
}

function TenantForm({
  api,
  onSave,
  onCancel,
}: {
  readonly api: TenantClient
  readonly onSave: (tenant: Tenant) => void
  readonly onCancel: () => void
}): ReactElement {
  const [name, setName] = useState('')
  const [typed, setTyped] = useState<string>()
  const id = typed ?? idOf(name)
  return (
    <Form
      title="Tenant"
      submit="Create the tenant"
      onSave={async () => onSave(await api.createTenant({ name, id }))}
      onCancel={onCancel}
    >
      <Field
        label="Name"
        help="A customer, a team or a partner. Its services see only its own runs."
        required
        maxLength={100}
        placeholder="Acme"
        value={name}
        onChange={setName}
      />
      <Field
        label="Id"
        help="Your runs carry it as tenantId. It cannot change."
        required
        maxLength={64}
        pattern="[A-Za-z0-9][A-Za-z0-9._\-]*"
        placeholder="acme"
        value={id}
        onChange={setTyped}
      />
    </Form>
  )
}

/** `Acme Tools, Inc.` is `acme-tools-inc`. */
const idOf = (name: string) =>
  name
    .normalize('NFKD')
    .toLowerCase()
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .slice(0, 64)
    .replace(/^-|-$/g, '')
