/** Small pieces the three admin screens share. */
import { type ReactElement, type ReactNode, useEffect, useRef } from 'react'
import { Icon } from '../ui/Icon'

export type Tone = 'done' | 'failed' | 'running' | 'waiting'

/** A state in one word. */
export const Chip = ({ tone, children }: { readonly tone: Tone; readonly children: string }) => (
  <span className="owd-chip" data-tone={tone}>
    {children}
  </span>
)

/** A screen: its name, what it is for, one main action, and the parts below them. */
export function Screen({
  title,
  about,
  action,
  children,
}: {
  readonly title: string
  readonly about: string
  readonly action?: ReactNode
  readonly children: ReactNode
}): ReactElement {
  return (
    <section className="owd-screen" aria-label={title}>
      <header className="owd-screen-head">
        <div>
          <h2>{title}</h2>
          <p>{about}</p>
        </div>
        {action}
      </header>
      {children}
    </section>
  )
}

/**
 * A list beside what is selected in it. When it is narrow, the list gives way to what the reader
 * picked, with a button that leads back.
 */
export function Split({
  label,
  list,
  back,
  children,
}: {
  readonly label: string
  readonly list: ReactNode
  /** Absent when both sides stay in view, one above the other. */
  readonly back?: {
    readonly label: string
    readonly isPicked: boolean
    readonly onPress: () => void
  }
  readonly children: ReactNode
}): ReactElement {
  const button = useRef<HTMLButtonElement>(null)
  const isPicked = back?.isPicked
  // The pressed row is gone when it is narrow, so the focus moves on. The button is hidden otherwise.
  useEffect(() => {
    if (isPicked && button.current?.offsetParent) button.current.focus()
  }, [isPicked])
  return (
    <div
      className="owd-split"
      data-view={isPicked === undefined ? 'both' : isPicked ? 'detail' : 'list'}
    >
      <nav className="owd-split-list" aria-label={label}>
        {list}
      </nav>
      <div className="owd-split-detail">
        {back && (
          <button ref={button} type="button" className="owd-back" onClick={back.onPress}>
            <Icon name="fold" />
            {back.label}
          </button>
        )}
        {children}
      </div>
    </div>
  )
}

/** One thing in a list, on two lines, with a word about it at the end. */
export function Row({
  title,
  about,
  end,
  isSelected,
  onPress,
}: {
  readonly title: string
  readonly about: ReactNode
  readonly end: ReactNode
  readonly isSelected: boolean
  readonly onPress: () => void
}): ReactElement {
  return (
    <button type="button" className="owd-item" aria-current={isSelected} onClick={onPress}>
      <span className="owd-lines">
        <strong>{title}</strong>
        <small>{about}</small>
      </span>
      {end}
    </button>
  )
}

/** A bordered box with a bar at the top, and a bar at the bottom when it has actions. */
export function Card({
  title,
  end,
  foot,
  children,
}: {
  readonly title: ReactNode
  readonly end?: ReactNode
  readonly foot?: ReactNode
  readonly children: ReactNode
}): ReactElement {
  return (
    <div className="owd-card">
      <header>
        {title}
        {end}
      </header>
      <div className="owd-card-body">{children}</div>
      {foot && <footer>{foot}</footer>}
    </div>
  )
}

export function Find({
  label,
  value,
  onChange,
}: {
  readonly label: string
  readonly value: string
  readonly onChange: (value: string) => void
}): ReactElement {
  return (
    <div className="owd-find">
      <Icon name="search" />
      <input
        type="search"
        placeholder={label}
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
      />
    </div>
  )
}

/** A few choices side by side. Pressing the chosen one again shows everything. */
export function Pills<V extends string>({
  label,
  options,
  value,
  onChange,
}: {
  readonly label: string
  readonly options: readonly (readonly [V, string])[]
  readonly value: V | ''
  readonly onChange: (value: V | '') => void
}): ReactElement {
  return (
    <fieldset className="owd-pills" aria-label={label}>
      {options.map(([option, words]) => (
        <button
          key={option}
          type="button"
          aria-pressed={option === value}
          onClick={() => onChange(option === value ? '' : option)}
        >
          {words}
        </button>
      ))}
    </fieldset>
  )
}

/** One of many choices. The empty value shows everything. */
export function Choice<V extends string>({
  label,
  all,
  options,
  value,
  onChange,
}: {
  readonly label: string
  /** Said for the empty value. */
  readonly all: string
  readonly options: readonly (readonly [V, string])[]
  readonly value: V | ''
  readonly onChange: (value: V | '') => void
}): ReactElement {
  return (
    <select
      className="owd-select"
      aria-label={label}
      title={label}
      value={value}
      onChange={(event) =>
        onChange(options.find(([option]) => option === event.target.value)?.[0] ?? '')
      }
    >
      <option value="">{all}</option>
      {options.map(([option, words]) => (
        <option key={option} value={option}>
          {words}
        </option>
      ))}
    </select>
  )
}

export function Fact({
  name,
  children,
}: {
  readonly name: string
  readonly children: ReactNode
}): ReactElement {
  return (
    <div>
      <dt>{name}</dt>
      <dd>{children}</dd>
    </div>
  )
}

export const None = ({ text }: { readonly text: string }) => (
  <span className="owd-none">{text}</span>
)

/** What went wrong, read out by a screen reader. It is always there, and empty when all is well. */
export const Problem = ({ text }: { readonly text: string | undefined }) => (
  <p className="owd-alert" role="alert">
    {text}
  </p>
)

export const Codes = ({
  items,
  empty,
}: {
  readonly items: readonly string[]
  readonly empty: string
}) =>
  items.length === 0 ? (
    <None text={empty} />
  ) : (
    <ul className="owd-codes">
      {items.map((item) => (
        <li key={item}>
          <code>{item}</code>
        </li>
      ))}
    </ul>
  )

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium', timeStyle: 'medium' })

/** A stored time in the reader's own time zone. The server's zone differs, so React may correct it. */
export const Moment = ({ at }: { readonly at: number }) => (
  <time dateTime={new Date(at).toISOString()} suppressHydrationWarning>
    {DATE.format(at)}
  </time>
)
