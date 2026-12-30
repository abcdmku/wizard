/** `<TenantManager>`: who may call the API, with which scopes, and the keys they sign in with. */
import type { OpenAPIDocument, Tenant, TenantStatus } from '@openwizard/http'
import { type CSSProperties, type ReactElement, useMemo, useState } from 'react'
import type { DevtoolsTheme } from '../../types'
import { IconButton } from '../../ui/IconButton'
import { Root } from '../../ui/Root'
import { operationsOf, scopesIn, tenantAPIIn } from '../api-document'
import { type AdminConnection, useCall } from '../connection'
import { Chip, Find, Pills, Problem, Row, Screen, Split } from '../parts'
import { useLoad } from '../use-load'
import { Onboarding, type Start } from './Onboarding'
import { TenantDetail } from './TenantDetail'
import { TENANT_STATE, TENANT_STATES, tenantAPI } from './tenant-api'

/** `<TenantManager>` props. @public */
export interface TenantManagerProps extends AdminConnection {
  /** What `openAPI({ title, version })` returns, with the routes of `createTenants` in it. */
  readonly document: OpenAPIDocument
  /** `false` disables every button that changes something. Default `true`. */
  readonly canWrite?: boolean
  readonly theme?: DevtoolsTheme
  readonly className?: string
  readonly style?: CSSProperties
}

/**
 * Onboard the systems that call your API. A guide creates a tenant, adds a service with the scopes
 * it needs and issues its first key. After that you change scopes, replace keys, and suspend a
 * service or a whole tenant. It needs `createTenants` of `@openwizard/http` in the API.
 * @public
 */
export function TenantManager(props: TenantManagerProps): ReactElement {
  return (
    <Root part="owd-admin" theme={props.theme} className={props.className} style={props.style}>
      <TenantScreen {...props} />
    </Root>
  )
}

export function TenantScreen({
  document,
  canWrite = true,
  ...connection
}: TenantManagerProps): ReactElement {
  const call = useCall(connection)
  const { path, scopes, operations } = useMemo(() => callable(document), [document])
  const api = useMemo(() => tenantAPI(call, path), [call, path])
  const [find, setFind] = useState('')
  const [status, setStatus] = useState<TenantStatus | ''>('')
  const [picked, setPicked] = useState<string>()
  const [start, setStart] = useState<Start>()
  const list = useLoad(path, api.tenants)
  const words = find.trim().toLowerCase()
  const shown = (list.data ?? []).filter(
    (one) =>
      (status === '' || one.status === status) &&
      `${one.name} ${one.id}`.toLowerCase().includes(words),
  )
  const selected = shown.find((one) => one.id === picked) ?? shown[0]
  const put = (next: Tenant) =>
    list.replace((all) =>
      all.some((one) => one.id === next.id)
        ? all.map((one) => (one.id === next.id ? next : one))
        : [next, ...all],
    )

  if (start !== undefined)
    return (
      <Onboarding
        start={start}
        api={api}
        scopes={scopes}
        operations={operations}
        baseUrl={connection.baseUrl}
        onTenant={put}
        onLeave={(tenant) => {
          setStart(undefined)
          if (tenant === undefined) return
          setPicked(tenant.id)
          setFind('')
          setStatus('')
        }}
      />
    )
  return (
    <Screen
      title="Tenants"
      about="A tenant has services that call this API. Each service has scopes and its own keys."
      action={
        <button
          type="button"
          className="owd-button"
          data-main
          disabled={!canWrite}
          onClick={() => setStart({})}
        >
          Onboard a tenant
        </button>
      }
    >
      <div className="owd-filters">
        <Find label="Find a tenant" value={find} onChange={setFind} />
        <Pills label="Status" options={TENANT_STATES} value={status} onChange={setStatus} />
        <span className="owd-total">
          {list.data && `${shown.length} tenant${shown.length === 1 ? '' : 's'}`}
        </span>
        <IconButton
          icon="refresh"
          label="Refresh the tenants"
          isDisabled={list.isLoading}
          onPress={list.reload}
        />
      </div>
      <Problem text={list.problem} />
      <Split
        label="Tenants"
        back={{
          label: 'All tenants',
          isPicked: picked !== undefined,
          onPress: () => setPicked(undefined),
        }}
        list={
          <ul className="owd-list">
            {shown.map((one) => (
              <li key={one.id}>
                <Row
                  title={one.name}
                  about={<code>{one.id}</code>}
                  end={<Chip {...TENANT_STATE[one.status]} />}
                  isSelected={one.id === selected?.id}
                  onPress={() => setPicked(one.id)}
                />
              </li>
            ))}
            {shown.length === 0 && (
              <li className="owd-empty">
                {list.isLoading
                  ? 'Loading'
                  : list.data === undefined
                    ? 'The tenants did not load.'
                    : list.data.length === 0
                      ? 'There are no tenants yet.'
                      : 'No tenant matches.'}
              </li>
            )}
          </ul>
        }
      >
        {selected && (
          <TenantDetail
            key={selected.id}
            tenant={selected}
            api={api}
            scopes={scopes}
            operations={operations}
            canWrite={canWrite}
            onChange={put}
            onOnboard={setStart}
          />
        )}
      </Split>
    </Screen>
  )
}

/** Where the routes are, the scopes a service can have, and the routes those can open. */
function callable(document: OpenAPIDocument) {
  const all = operationsOf(document)
  const { path = '/tenants', grantable = [] } = tenantAPIIn(document, all) ?? {}
  const operations = all.filter(
    (one) => one.kind === 'request' && one.scopes.every((scope) => grantable.includes(scope)),
  )
  const scopes = scopesIn(document, operations).filter((one) => grantable.includes(one.name))
  return { path, scopes, operations }
}
