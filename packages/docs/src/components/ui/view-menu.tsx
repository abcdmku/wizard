import { SlidersHorizontal } from 'lucide-react'
import { type ReactNode, useEffect, useRef } from 'react'

/** One small menu for everything a reader can change about a view. */
export function ViewMenu({
  children,
  onReset,
  isDefault,
}: {
  readonly children: ReactNode
  readonly onReset: () => void
  readonly isDefault: boolean
}) {
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const close = (event: Event) => {
      const box = menu.current
      if (!box?.open) return
      if (event instanceof KeyboardEvent) {
        if (event.key !== 'Escape') return
        event.preventDefault()
        box.querySelector('summary')?.focus()
      } else if (event.target instanceof Node && box.contains(event.target)) return
      box.open = false
    }
    document.addEventListener('pointerdown', close)
    document.addEventListener('keydown', close, true)
    return () => {
      document.removeEventListener('pointerdown', close)
      document.removeEventListener('keydown', close, true)
    }
  }, [])
  return (
    <details className="view-menu" ref={menu}>
      <summary className="button button-line">
        <SlidersHorizontal aria-hidden="true" />
        View
      </summary>
      <div>
        {children}
        <button type="button" className="view-reset" onClick={onReset} disabled={isDefault}>
          Reset to defaults
        </button>
      </div>
    </details>
  )
}

export function Toggle({
  label,
  hint,
  isOn,
  onChange,
}: {
  readonly label: string
  readonly hint?: string
  readonly isOn: boolean
  readonly onChange: (isOn: boolean) => void
}) {
  return (
    <label className="view-row">
      <span>
        {label}
        {hint && <small>{hint}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={isOn}
        aria-checked={isOn}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  )
}

export function Choice<T extends string | number>({
  label,
  options,
  value,
  onChange,
}: {
  readonly label: string
  readonly options: ReadonlyArray<readonly [value: T, label: string]>
  readonly value: T
  readonly onChange: (value: T) => void
}) {
  return (
    <fieldset className="view-row">
      <legend>{label}</legend>
      <span aria-hidden="true">{label}</span>
      <div className="segments">
        {options.map(([option, text]) => (
          <label key={option}>
            <input
              type="radio"
              name={label}
              checked={option === value}
              onChange={() => onChange(option)}
            />
            {text}
          </label>
        ))}
      </div>
    </fieldset>
  )
}
