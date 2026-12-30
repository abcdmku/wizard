/** `<Admin>`: webhooks, endpoints and scopes of one API, from its OpenAPI document. */
import type { OpenAPIDocument } from '@openwizard/http'
import { type CSSProperties, type ReactElement, type ReactNode, useMemo, useState } from 'react'
import { useControlled } from '../hooks/use-controlled'
import type { DevtoolsTheme } from '../types'
import { Mark } from '../ui/Mark'
import { Root } from '../ui/Root'
import { operationsOf, subscriptionAPIsIn } from './api-document'
import { type AdminConnection, isRecord, useCall } from './connection'
import { EndpointScreen } from './endpoints/EndpointExplorer'
import { Problem, Screen } from './parts'
import { ScopeScreen } from './scopes/ScopeExplorer'
import { useLoad } from './use-load'
import { WebhookScreen } from './webhooks/WebhookManager'

/** A screen of `<Admin>`. @public */
export type AdminScreen = 'webhooks' | 'endpoints' | 'scopes'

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
  ['webhooks', 'Webhooks'],
  ['endpoints', 'Endpoints'],
  ['scopes', 'Scopes'],
]

/**
 * Three admin screens for the API that `@openwizard/http` generates. Webhooks manages who receives
 * which events. Endpoints explains every route. Scopes shows what a set of scopes opens. It reads
 * the OpenAPI document, so a route you add appears here without more code.
 * @public
 */
export function Admin(props: AdminProps): ReactElement {
  const { document: source, fetch, headers, baseUrl, scopes } = props
  const [screen, setScreen] = useControlled(props.screen, 'webhooks', props.onScreenChange)
  const connection = {
    ...(fetch === undefined ? {} : { fetch }),
    ...(headers === undefined ? {} : { headers }),
    ...(baseUrl === undefined ? {} : { baseUrl }),
  }
  const call = useCall(connection)
  const fetched = useLoad(typeof source === 'string' ? source : '', async (signal) =>
    typeof source === 'string' ? readDocument(await call('GET', source, { signal })) : undefined,
  )
  const document = typeof source === 'string' ? fetched.data : source
  return (
    <Root part="owd-admin" theme={props.theme} className={props.className} style={props.style}>
      <header className="owd-topbar">
        <p className="owd-brand">
          <Mark />
          <strong>{document?.info.title}</strong>
        </p>
        <nav aria-label="Admin screens">
          {SCREENS.map(([name, label]) => (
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
      ) : screen === 'webhooks' ? (
        <Webhooks document={document} scopes={scopes} connection={connection} />
      ) : screen === 'endpoints' ? (
        <EndpointScreen document={document} baseUrl={baseUrl ?? serverOf(document)} />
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
  scopes,
  connection,
}: {
  readonly document: OpenAPIDocument
  readonly scopes: readonly string[] | undefined
  readonly connection: AdminConnection
}): ReactElement {
  const apis = useMemo(() => subscriptionAPIsIn(document, operationsOf(document)), [document])
  const [id, setId] = useState('')
  const api = apis.find((one) => one.id === id) ?? apis[0]
  const server = serverOf(document)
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
      {...(server === undefined ? {} : { baseUrl: server })}
      {...connection}
      path={api.path}
      events={api.events}
      canWrite={api.writeScopes.every((scope) => scopes?.includes(scope) ?? true)}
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

const serverOf = (document: OpenAPIDocument): string | undefined => document.servers?.[0]?.url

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
