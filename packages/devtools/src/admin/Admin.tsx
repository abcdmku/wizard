/** `<Admin>`: tenants, webhooks, endpoints and scopes of one API, from its OpenAPI document. */
import type { OpenAPIDocument } from '@openwizard/http'
import { type CSSProperties, type ReactElement, type ReactNode, useMemo, useState } from 'react'
import { useControlled } from '../hooks/use-controlled'
import type { DevtoolsTheme } from '../types'
import { Mark } from '../ui/Mark'
import { Root } from '../ui/Root'
import { operationsOf, subscriptionAPIsIn, tenantAPIIn } from './api-document'
import { type AdminConnection, isRecord, useCall } from './connection'
import { EndpointScreen } from './endpoints/EndpointExplorer'
import { Problem, Screen } from './parts'
import { ScopeScreen } from './scopes/ScopeExplorer'
import { TenantScreen } from './tenants/TenantManager'
import { useLoad } from './use-load'
import { WebhookScreen } from './webhooks/WebhookManager'

/** A screen of `<Admin>`. @public */
export type AdminScreen = 'tenants' | 'webhooks' | 'endpoints' | 'scopes'

/** `<Admin>` props. Only `document` is required. @public */
export interface AdminProps extends AdminConnection {
  /**
   * What `openAPI({ title, version })` of `createHTTP` or `combineHTTP` returns, or the URL that
   * serves it as JSON.
   */
  readonly document: OpenAPIDocument | string
  /**
   * The scopes of the signed-in caller. Buttons that need another scope are disabled, and the
   * scope screen starts with these. Without it every button is enabled and the API decides.
   */
  readonly scopes?: readonly string[]
  /** Hold the open screen in your app, for example in the URL. */
  readonly screen?: AdminScreen
  readonly onScreenChange?: (screen: AdminScreen) => void
  /** Your own controls at the end of the header, such as the account menu. */
  readonly actions?: ReactNode
  readonly theme?: DevtoolsTheme
  readonly className?: string
  readonly style?: CSSProperties
}

const SCREENS: readonly (readonly [AdminScreen, string])[] = [
  ['tenants', 'Tenants'],
  ['webhooks', 'Webhooks'],
  ['endpoints', 'Endpoints'],
  ['scopes', 'Scopes'],
]

/**
 * Admin screens for the API that `@openwizard/http` generates. Tenants onboards the systems that
 * call it, and is there when the API has the routes of `createTenants`. Webhooks manages who
 * receives which events. Endpoints explains every route. Scopes shows what a set of scopes opens.
 * It reads the OpenAPI document, so a route you add appears here without more code.
 * @public
 */
export function Admin(props: AdminProps): ReactElement {
  const { document: source, fetch, headers, baseUrl, scopes } = props
  const given = {
    ...(fetch === undefined ? {} : { fetch }),
    ...(headers === undefined ? {} : { headers }),
  }
  const call = useCall({ ...given, ...(baseUrl === undefined ? {} : { baseUrl }) })
  const fetched = useLoad(typeof source === 'string' ? source : '', async (signal) =>
    typeof source === 'string' ? readDocument(await call('GET', source, { signal })) : undefined,
  )
  const document = typeof source === 'string' ? fetched.data : source
  const start = baseUrl ?? document?.servers?.[0]?.url
  const connection = { ...given, ...(start === undefined ? {} : { baseUrl: start }) }
  const tenants = useMemo(
    () => document && tenantAPIIn(document, operationsOf(document)),
    [document],
  )
  const [chosen, setScreen] = useControlled<AdminScreen | undefined>(
    props.screen,
    undefined,
    (next) => next && props.onScreenChange?.(next),
  )
  const screen = chosen ?? (tenants === undefined ? 'webhooks' : 'tenants')
  const holds = (needed: readonly string[]) =>
    needed.every((scope) => scopes?.includes(scope) ?? true)
  return (
    <Root part="owd-admin" theme={props.theme} className={props.className} style={props.style}>
      <header className="owd-topbar">
        <p className="owd-brand">
          <Mark />
          <strong>{document?.info.title}</strong>
        </p>
        <nav aria-label="Admin screens">
          {SCREENS.filter(([name]) => name !== 'tenants' || tenants).map(([name, label]) => (
            <button
              key={name}
              type="button"
              className="owd-tab"
              aria-current={screen === name ? 'page' : undefined}
              onClick={() => setScreen(name)}
            >
              {label}
            </button>
          ))}
        </nav>
        {props.actions !== undefined && <div className="owd-topbar-end">{props.actions}</div>}
      </header>
      {document === undefined ? (
        <div className="owd-screen">
          {fetched.isLoading ? <p className="owd-empty">Loading</p> : null}
          <Problem text={fetched.problem} />
        </div>
      ) : screen === 'tenants' ? (
        tenants === undefined ? (
          <Screen title="Tenants" about="This API does not manage its tenants.">
            <p className="owd-empty">
              Add <code>createTenants</code> to <code>combineHTTP</code> to onboard them here.
            </p>
          </Screen>
        ) : (
          <TenantScreen {...connection} document={document} canWrite={holds(tenants.writeScopes)} />
        )
      ) : screen === 'webhooks' ? (
        <Webhooks document={document} holds={holds} connection={connection} />
      ) : screen === 'endpoints' ? (
        <EndpointScreen document={document} baseUrl={start} />
      ) : (
        <ScopeScreen
          document={document}
          {...(scopes === undefined ? {} : { defaultSelected: scopes })}
        />
      )}
    </Root>
  )
}

/** The subscriptions of each `createWebhookSubscriptions` in the document. */
function Webhooks({
  document,
  holds,
  connection,
}: {
  readonly document: OpenAPIDocument
  readonly holds: (scopes: readonly string[]) => boolean
  readonly connection: AdminConnection
}): ReactElement {
  const apis = useMemo(() => subscriptionAPIsIn(document, operationsOf(document)), [document])
  const [id, setId] = useState('')
  const api = apis.find((one) => one.id === id) ?? apis[0]
  if (api === undefined)
    return (
      <Screen title="Webhooks" about="This API sends no webhooks.">
        <p className="owd-empty">
          Add <code>createWebhookSubscriptions</code> to <code>combineHTTP</code> to offer them.
        </p>
      </Screen>
    )
  return (
    <WebhookScreen
      key={api.path}
      {...connection}
      path={api.path}
      events={api.events}
      canWrite={holds(api.writeScopes)}
      filters={
        apis.length > 1 && (
          <select
            className="owd-select"
            aria-label="API"
            value={api.id}
            onChange={(event) => setId(event.target.value)}
          >
            {apis.map((one) => (
              <option key={one.id}>{one.id}</option>
            ))}
          </select>
        )
      }
    />
  )
}

/** Fails with a sentence when the URL serves something else, such as the page of a sign-in. */
function readDocument(value: unknown): OpenAPIDocument {
  if (isDocument(value)) return value
  throw new Error('The address did not answer with an OpenAPI 3.1 document.')
}

const isDocument = (value: unknown): value is OpenAPIDocument =>
  isRecord(value) &&
  typeof value.openapi === 'string' &&
  value.openapi.startsWith('3.1') &&
  isRecord(value.info) &&
  isRecord(value.paths) &&
  isRecord(value.components)
