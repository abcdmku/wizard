import { Children, type KeyboardEvent, type ReactNode, useId, useState } from 'react'

export function Callout({
  type = 'info',
  title,
  children,
}: {
  readonly type?: 'info' | 'tip' | 'warning' | 'danger'
  readonly title?: string
  readonly children: ReactNode
}) {
  return (
    <aside className="callout" data-kind={type}>
      {title && <strong>{title}</strong>}
      {children}
    </aside>
  )
}

export function Steps({ children }: { readonly children: ReactNode }) {
  return <ol className="steps">{children}</ol>
}

export function Step({
  title,
  children,
}: {
  readonly title: string
  readonly children: ReactNode
}) {
  return (
    <li>
      <h3>{title}</h3>
      {children}
    </li>
  )
}

export function Tabs({
  items,
  children,
}: {
  readonly items: readonly string[]
  readonly children: ReactNode
}) {
  const [active, setActive] = useState(0)
  const id = useId()
  const panels = Children.toArray(children)
  const navigate = (event: KeyboardEvent<HTMLButtonElement>) => {
    const targets: Record<string, number> = {
      ArrowLeft: (active + items.length - 1) % items.length,
      ArrowRight: (active + 1) % items.length,
      Home: 0,
      End: items.length - 1,
    }
    const index = targets[event.key]
    if (index === undefined) return
    event.preventDefault()
    setActive(index)
    event.currentTarget.ownerDocument.getElementById(`${id}-tab-${index}`)?.focus()
  }
  return (
    <div>
      <div className="article-tabs" role="tablist" aria-label="Examples">
        {items.map((item, index) => (
          <button
            key={item}
            id={`${id}-tab-${index}`}
            type="button"
            role="tab"
            aria-controls={`${id}-panel-${index}`}
            aria-selected={active === index}
            tabIndex={active === index ? 0 : -1}
            onKeyDown={navigate}
            onClick={() => setActive(index)}
          >
            {item}
          </button>
        ))}
      </div>
      {items.map((item, index) => (
        <div
          key={item}
          role="tabpanel"
          id={`${id}-panel-${index}`}
          aria-labelledby={`${id}-tab-${index}`}
          hidden={active !== index}
        >
          {active === index && panels[index]}
        </div>
      ))}
    </div>
  )
}

export function Tab({ children }: { readonly label?: string; readonly children: ReactNode }) {
  return <>{children}</>
}

export function Badge({ children }: { readonly children: ReactNode }) {
  return <span className="badge">{children}</span>
}
