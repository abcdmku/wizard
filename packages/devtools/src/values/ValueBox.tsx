import { type ReactElement, useContext } from 'react'
import { CopyButton } from '../ui/IconButton'
import { type ValueOrigin, ValuesContext } from './context'

/** JSON drops or rejects these, and a developer needs to see that they are there. */
function visible(_key: string, value: unknown): unknown {
  if (typeof value === 'bigint') return `${value}n`
  if (typeof value === 'function') return '[function]'
  return value === undefined ? '[undefined]' : value
}

const textOf = (value: unknown) => JSON.stringify(value, visible, 2) ?? 'undefined'

/** One value in a box that keeps its size, so the value can arrive without moving anything. */
export function ValueBox({
  label,
  value,
  origin,
  empty,
}: {
  readonly label: string
  readonly value: unknown
  readonly origin: ValueOrigin
  /** Said in place of a value that is not there. */
  readonly empty: string
}): ReactElement {
  const { renderValue } = useContext(ValuesContext)
  const hasValue = value !== undefined
  const custom = hasValue ? renderValue?.(value, origin) : undefined
  return (
    <section className="owd-value" aria-label={label}>
      <h4>{label}</h4>
      {hasValue && <CopyButton label={`Copy the ${origin.field}`} text={() => textOf(value)} />}
      <div className="owd-value-box" tabIndex={hasValue ? 0 : -1}>
        {hasValue ? (custom ?? <pre>{textOf(value)}</pre>) : <p>{empty}</p>}
      </div>
    </section>
  )
}
