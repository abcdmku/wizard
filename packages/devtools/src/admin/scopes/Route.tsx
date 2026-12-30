import type { ReactElement } from 'react'
import { Icon } from '../../ui/Icon'
import { isOpen, type Operation } from '../api-document'

/** One route in a list, with a tick when `granted` opens it and what is missing when not. */
export function Route({
  operation,
  granted,
}: {
  readonly operation: Operation
  readonly granted: ReadonlySet<string>
}): ReactElement {
  const { summary, method, path, scopes } = operation
  const open = isOpen(operation, granted)
  return (
    <li className="owd-item" data-tone={open ? 'done' : undefined}>
      <Icon name={open ? 'check' : 'close'} />
      <span className="owd-lines">
        <strong>{summary}</strong>
        <small>
          <code>
            {method} {path}
          </code>
        </small>
      </span>
      <small>
        {!open
          ? `Needs ${scopes.filter((scope) => !granted.has(scope)).join(' and ')}`
          : scopes.length === 0
            ? 'Open without a scope'
            : 'Open'}
      </small>
    </li>
  )
}

export const routes = (count: number) => (count === 1 ? '1 route' : `${count} routes`)
