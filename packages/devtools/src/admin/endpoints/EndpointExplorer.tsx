/** `<EndpointExplorer>`: every route of an API, the webhooks it receives and those it sends. */
import type { OpenAPIDocument } from '@openwizard/http'
import { type CSSProperties, type ReactElement, useMemo, useState } from 'react'
import type { DevtoolsTheme } from '../../types'
import { Root } from '../../ui/Root'
import { type Operation, type OperationKind, operationsOf } from '../api-document'
import { Find, Pills, Row, Screen, Split } from '../parts'
import { OperationDetail } from './OperationDetail'

/** `<EndpointExplorer>` props. @public */
export interface EndpointExplorerProps {
  /** What `openAPI({ title, version })` of `createHTTP` or `combineHTTP` returns. */
  readonly document: OpenAPIDocument
  /** What the paths start with in a copied command. Defaults to the origin of the page. */
  readonly baseUrl?: string
  readonly theme?: DevtoolsTheme
  readonly className?: string
  readonly style?: CSSProperties
}

const KINDS: readonly (readonly [OperationKind, string])[] = [
  ['request', 'Requests'],
  ['receives', 'Received webhooks'],
  ['sends', 'Sent webhooks'],
]

/**
 * Read an API without leaving the page: what each route takes and answers, the scopes it needs,
 * the signed webhooks the API receives and the ones it sends.
 * @public
 */
export function EndpointExplorer(props: EndpointExplorerProps): ReactElement {
  return (
    <Root part="owd-admin" theme={props.theme} className={props.className} style={props.style}>
      <EndpointScreen document={props.document} baseUrl={props.baseUrl} />
    </Root>
  )
}

export function EndpointScreen({
  document,
  baseUrl,
}: {
  readonly document: OpenAPIDocument
  readonly baseUrl: string | undefined
}): ReactElement {
  const operations = useMemo(() => operationsOf(document), [document])
  const [find, setFind] = useState('')
  const [kind, setKind] = useState<OperationKind | ''>('')
  const [key, setKey] = useState<string>()
  const shown = operations.filter(
    (one) => (kind === '' || one.kind === kind) && matches(one, find.trim().toLowerCase()),
  )
  const selected = shown.find((one) => one.key === key) ?? shown[0]
  const groups = [...new Set(shown.map((one) => one.group))]
  return (
    <Screen
      title="Endpoints"
      about="Every route of this API, the webhooks it receives and the webhooks it sends."
    >
      <div className="owd-filters">
        <Find label="Find an endpoint" value={find} onChange={setFind} />
        <Pills label="Direction" options={KINDS} value={kind} onChange={setKind} />
        <span className="owd-total">
          {shown.length} of {operations.length}
        </span>
      </div>
      <Split
        label="Endpoints"
        back={{
          label: 'All endpoints',
          isPicked: key !== undefined,
          onPress: () => setKey(undefined),
        }}
        list={
          <>
            {groups.map((group) => (
              <section key={group} aria-label={group}>
                <h3>{group}</h3>
                <ul className="owd-list">
                  {membersOf(shown, group).map((one) => (
                    <li key={one.key}>
                      <Row
                        title={one.summary}
                        about={<code>{one.path}</code>}
                        end={<code>{LABEL[one.kind] ?? one.method}</code>}
                        isSelected={one.key === selected?.key}
                        onPress={() => setKey(one.key)}
                      />
                    </li>
                  ))}
                </ul>
              </section>
            ))}
            {shown.length === 0 && (
              <div className="owd-list">
                <p className="owd-empty">No endpoint matches.</p>
              </div>
            )}
          </>
        }
      >
        {selected !== undefined && (
          <OperationDetail
            key={selected.key}
            document={document}
            operation={selected}
            baseUrl={baseUrl}
          />
        )}
      </Split>
    </Screen>
  )
}

const membersOf = (operations: readonly Operation[], group: string) =>
  operations.filter((one) => one.group === group)

const LABEL: { readonly [K in OperationKind]?: string } = { receives: 'Received', sends: 'Sent' }

const matches = (operation: Operation, words: string) =>
  words === '' ||
  [operation.path, operation.summary, operation.method, ...operation.scopes].some((text) =>
    text.toLowerCase().includes(words),
  )
