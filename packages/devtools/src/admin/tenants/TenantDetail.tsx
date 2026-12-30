import type { Tenant, TenantService } from '@openwizard/http'
import { type ReactElement, useState } from 'react'
import { Actions, Field, Form } from '../actions'
import type { Operation, Scope } from '../api-document'
import { Card, Chip, Fact, Moment, Problem } from '../parts'
import { useLoad } from '../use-load'
import type { Start } from './Onboarding'
import { ServiceCard } from './ServiceCard'
import { ServiceForm } from './ServiceForm'
import { TENANT_STATE, type TenantClient } from './tenant-api'

/** One tenant, and each of its services with its scopes and keys. */
export function TenantDetail({
  tenant,
  api,
  scopes,
  operations,
  canWrite,
  onChange,
  onOnboard,
}: {
  readonly tenant: Tenant
  readonly api: TenantClient
  readonly scopes: readonly Scope[]
  readonly operations: readonly Operation[]
  readonly canWrite: boolean
  readonly onChange: (next: Tenant) => void
  readonly onOnboard: (start: Start) => void
}): ReactElement {
  const { id, name, status } = tenant
  const [edited, setEdited] = useState<'tenant' | TenantService>()
  const services = useLoad(id, (signal) => api.services(id, signal))
  const change = async (body: Parameters<TenantClient['updateTenant']>[1]) =>
    onChange(await api.updateTenant(id, body))
  const put = (next: TenantService) =>
    services.replace((all) => all.map((one) => (one.id === next.id ? next : one)))

  if (edited === 'tenant')
    return (
      <Rename
        name={name}
        onSave={async (next) => {
          await change({ name: next })
          setEdited(undefined)
        }}
        onCancel={() => setEdited(undefined)}
      />
    )
  if (edited !== undefined)
    return (
      <ServiceForm
        service={edited}
        scopes={scopes}
        operations={operations}
        onSave={async ({ name: next, scopes: chosen }) => {
          // Only what differs, so an edit cannot undo a change someone else made to the other.
          const isSame =
            chosen.length === edited.scopes.length &&
            chosen.every((one) => edited.scopes.includes(one))
          const body = {
            ...(next === edited.name ? {} : { name: next }),
            ...(isSame ? {} : { scopes: chosen }),
          }
          if (Object.keys(body).length > 0) put(await api.updateService(edited, body))
          setEdited(undefined)
        }}
        onCancel={() => setEdited(undefined)}
      />
    )
  return (
    <article className="owd-detail" aria-label={name}>
      <Card
        title={<h3>{name}</h3>}
        end={<Chip {...TENANT_STATE[status]} />}
        foot={
          <Actions
            actions={[
              { label: 'Rename', isDisabled: !canWrite, run: () => setEdited('tenant') },
              status === 'active'
                ? {
                    label: 'Suspend',
                    isDisabled: !canWrite,
                    run: () => change({ status: 'suspended' }),
                    question: {
                      text: 'Suspend it? Every key of its services stops working at once.',
                      yes: 'Suspend',
                    },
                  }
                : {
                    label: 'Resume',
                    isDisabled: !canWrite,
                    run: () => change({ status: 'active' }),
                  },
            ]}
          />
        }
      >
        <dl className="owd-facts">
          <Fact name="Id">
            <code>{id}</code>
          </Fact>
          <Fact name="Created">
            <Moment at={tenant.createdAt} />
          </Fact>
          <Fact name="Changed">
            <Moment at={tenant.updatedAt} />
          </Fact>
        </dl>
      </Card>
      <section className="owd-group" aria-label="Services">
        <header>
          <h3>Services</h3>
          <button
            type="button"
            className="owd-button"
            disabled={!canWrite}
            onClick={() => onOnboard({ tenant })}
          >
            Add a service
          </button>
        </header>
        <Problem text={services.problem} />
        {services.data?.map((service) => (
          <ServiceCard
            key={service.id}
            service={service}
            api={api}
            operations={operations}
            canWrite={canWrite}
            onEdit={() => setEdited(service)}
            onChange={put}
            onKey={() => onOnboard({ tenant, service })}
          />
        ))}
        {!services.data?.length && services.problem === undefined && (
          <p className="owd-empty">
            {services.isLoading ? 'Loading' : 'Nothing calls the API for this tenant yet.'}
          </p>
        )}
      </section>
    </article>
  )
}

function Rename({
  name: old,
  onSave,
  onCancel,
}: {
  readonly name: string
  readonly onSave: (name: string) => Promise<unknown>
  readonly onCancel: () => void
}): ReactElement {
  const [name, setName] = useState(old)
  return (
    <Form title={`Rename ${old}`} submit="Save" onSave={() => onSave(name)} onCancel={onCancel}>
      <Field label="Name" required maxLength={100} value={name} onChange={setName} />
    </Form>
  )
}
