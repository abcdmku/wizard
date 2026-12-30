/** `<ScopeExplorer>`: what each scope opens, and what a caller with a set of them can do. */
import type { OpenAPIDocument } from '@openwizard/http'
import { type CSSProperties, type ReactElement, useMemo, useState } from 'react'
import { useControlled } from '../../hooks/use-controlled'
import type { DevtoolsTheme } from '../../types'
import { Icon } from '../../ui/Icon'
import { CopyButton } from '../../ui/IconButton'
import { Root } from '../../ui/Root'
import { isOpen, operationsOf, scopesIn } from '../api-document'
import { Card, Pills, Screen, Split } from '../parts'

/** `<ScopeExplorer>` props. It keeps the chosen scopes itself unless you pass `selected`. @public */
export interface ScopeExplorerProps {
  /** What `openAPI({ title, version })` of `createHTTP` or `combineHTTP` returns. */
  readonly document: OpenAPIDocument
  readonly selected?: readonly string[]
  /** The scopes chosen at first, such as those of the signed-in caller. */
  readonly defaultSelected?: readonly string[]
  readonly onSelectedChange?: (scopes: readonly string[]) => void
  readonly theme?: DevtoolsTheme
  readonly className?: string
  readonly style?: CSSProperties
}

/**
 * Choose scopes and see which routes they open. Use it to decide what to grant a new client: the
 * copy button puts the chosen scopes in the clipboard, separated by spaces as OAuth expects.
 * It grants nothing. Your `verify` function decides what a token holds.
 * @public
 */
export function ScopeExplorer(props: ScopeExplorerProps): ReactElement {
  return (
    <Root part="owd-admin" theme={props.theme} className={props.className} style={props.style}>
      <ScopeScreen {...props} />
    </Root>
  )
}

const NONE: readonly string[] = []

export function ScopeScreen(props: ScopeExplorerProps): ReactElement {
  const { document } = props
  const [selected, setSelected] = useControlled(
    props.selected,
    props.defaultSelected ?? NONE,
    props.onSelectedChange,
  )
  const [access, setAccess] = useState<'open' | 'closed' | ''>('')
  const operations = useMemo(
    () => operationsOf(document).filter((one) => one.kind === 'request'),
    [document],
  )
  const scopes = useMemo(() => scopesIn(document, operations), [document, operations])
  const granted = new Set(selected)
  const open = operations.filter((one) => isOpen(one, granted))
  const shown = operations.filter(
    (one) => access === '' || open.includes(one) === (access === 'open'),
  )
  return (
    <Screen
      title="Scopes"
      about="Choose scopes to see which routes they open. Nothing here grants access."
    >
      <Split
        label="Scopes"
        list={
          <Card
            title={<h3>{selected.length} chosen</h3>}
            end={<CopyButton label="Copy the chosen scopes" text={() => selected.join(' ')} />}
          >
            <ul className="owd-list">
              {scopes.map(({ name, description, operations: uses }) => (
                <li key={name}>
                  <label className="owd-item">
                    <input
                      type="checkbox"
                      checked={granted.has(name)}
                      onChange={(event) =>
                        setSelected(
                          event.target.checked
                            ? [...selected, name]
                            : selected.filter((one) => one !== name),
                        )
                      }
                    />
                    <span className="owd-lines">
                      <code>{name}</code>
                      <small>{description || routes(uses.length)}</small>
                    </span>
                  </label>
                </li>
              ))}
              {scopes.length === 0 && <li className="owd-empty">This API declares no scopes.</li>}
            </ul>
          </Card>
        }
      >
        <Card
          title={
            <h3 role="status">
              Opens {open.length} of {routes(operations.length)}
            </h3>
          }
          end={<Pills label="Access" options={ACCESS} value={access} onChange={setAccess} />}
        >
          <ul className="owd-list">
            {shown.map((one) => {
              const missing = one.scopes.filter((scope) => !granted.has(scope))
              return (
                <li
                  key={one.key}
                  className="owd-item"
                  data-tone={missing.length > 0 ? undefined : 'done'}
                >
                  <Icon name={missing.length > 0 ? 'close' : 'check'} />
                  <span className="owd-lines">
                    <strong>{one.summary}</strong>
                    <small>
                      <code>
                        {one.method} {one.path}
                      </code>
                    </small>
                  </span>
                  <small>
                    {missing.length > 0
                      ? `Needs ${missing.join(' and ')}`
                      : one.scopes.length === 0
                        ? 'Open without a scope'
                        : 'Open'}
                  </small>
                </li>
              )
            })}
            {shown.length === 0 && <li className="owd-empty">No route is {access}.</li>}
          </ul>
        </Card>
      </Split>
    </Screen>
  )
}

const ACCESS = [
  ['open', 'Open'],
  ['closed', 'Closed'],
] as const
const routes = (count: number) => (count === 1 ? '1 route' : `${count} routes`)
