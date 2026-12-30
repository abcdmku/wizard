import type { TenantKeyView, TenantService } from '@openwizard/http'
import { type ReactElement, useState } from 'react'
import { Actions } from '../actions'
import { isOpen, type Operation } from '../api-document'
import { reasonOf } from '../connection'
import { Card, Chip, Codes, Fact, Moment, None, Problem } from '../parts'
import { routes } from '../scopes/Route'
import { useLoad } from '../use-load'
import { keyState, TENANT_STATE, type TenantClient } from './tenant-api'

/** One system of a tenant: what it may do, and the keys it signs in with. */
export function ServiceCard({
  service,
  api,
  operations,
  canWrite,
  onEdit,
  onChange,
  onKey,
}: {
  readonly service: TenantService
  readonly api: TenantClient
  readonly operations: readonly Operation[]
  readonly canWrite: boolean
  readonly onEdit: () => void
  readonly onChange: (next: TenantService) => void
  readonly onKey: () => void
}): ReactElement {
  const { name, scopes, status } = service
  const granted = new Set(scopes)
  const open = operations.filter((one) => isOpen(one, granted)).length
  const isDisabled = !canWrite
  return (
    <Card
      title={<h3>{name}</h3>}
      end={<Chip {...TENANT_STATE[status]} />}
      foot={
        <Actions
          actions={[
            { label: 'New key', isDisabled, run: onKey },
            { label: 'Edit', isDisabled, run: onEdit },
            status === 'active'
              ? {
                  label: 'Suspend',
                  isDisabled,
                  run: async () =>
                    onChange(await api.updateService(service, { status: 'suspended' })),
                  question: {
                    text: 'Suspend it? Its keys stop working at once, until you resume it.',
                    yes: 'Suspend',
                  },
                }
              : {
                  label: 'Resume',
                  isDisabled,
                  run: async () => onChange(await api.updateService(service, { status: 'active' })),
                },
          ]}
        />
      }
    >
      <dl className="owd-facts">
        <Fact name="Scopes">
          <Codes items={scopes} empty="None" />
        </Fact>
        <Fact name="Opens">
          {open} of {routes(operations.length)}
        </Fact>
      </dl>
      <Keys service={service} api={api} canWrite={canWrite} />
    </Card>
  )
}

function Keys({
  service,
  api,
  canWrite,
}: {
  readonly service: TenantService
  readonly api: TenantClient
  readonly canWrite: boolean
}): ReactElement {
  const keys = useLoad(service.id, (signal) => api.keys(service, signal))
  const [asked, setAsked] = useState<string>()
  const [refused, setRefused] = useState<string>()
  const revoke = async ({ id }: TenantKeyView) => {
    setAsked(undefined)
    setRefused(undefined)
    try {
      const next = await api.revokeKey(service, id)
      keys.replace((all) => all.map((one) => (one.id === id ? next : one)))
    } catch (error) {
      setRefused(reasonOf(error))
    }
  }
  return (
    <section aria-label={`Keys of ${service.name}`}>
      <h4>Keys</h4>
      <Problem text={refused ?? keys.problem} />
      {keys.data === undefined || keys.data.length === 0 ? (
        <None text={keys.isLoading ? 'Loading' : 'It has no key, so it cannot sign in.'} />
      ) : (
        <ul className="owd-schema">
          {keys.data.map((key) => (
            <li key={key.id} className="owd-key">
              <code>owk_…{key.hint}</code>
              <small>
                <LastUse of={key} />
              </small>
              <Chip {...keyState(key)} />
              {asked === key.id ? (
                <button type="button" className="owd-button" data-main onClick={() => revoke(key)}>
                  Revoke for good
                </button>
              ) : (
                key.revokedAt === undefined && (
                  <button
                    type="button"
                    className="owd-button"
                    disabled={!canWrite}
                    aria-label={`Revoke the key that ends in ${key.hint}`}
                    onClick={() => setAsked(key.id)}
                  >
                    Revoke
                  </button>
                )
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}

function LastUse({ of: { lastUsedAt, revokedAt, expiresAt } }: { readonly of: TenantKeyView }) {
  if (revokedAt !== undefined)
    return (
      <>
        Revoked <Moment at={revokedAt} />
      </>
    )
  return (
    <>
      {lastUsedAt === undefined ? (
        'Not used yet'
      ) : (
        <>
          Used <Moment at={lastUsedAt} />
        </>
      )}
      {expiresAt !== undefined && (
        <>
          <br />
          {expiresAt > Date.now() ? 'Expires' : 'Expired'} <Moment at={expiresAt} />
        </>
      )}
    </>
  )
}
