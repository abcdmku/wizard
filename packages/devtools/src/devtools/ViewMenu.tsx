/** Everything a reader can change about the panel, in one small menu. */

import { type ReactElement, type ReactNode, useEffect, useId, useRef } from 'react'
import type { Settings } from '../settings/use-settings'
import { type DevtoolsPane, type DevtoolsView, PANES } from '../settings/view'
import { Icon } from '../ui/Icon'
import { IconButton } from '../ui/IconButton'

const PANE_NAMES = { map: 'Map', step: 'Step', events: 'Events' } as const

export function ViewMenu({ settings }: { readonly settings: Settings }): ReactElement {
  const { view, change, reset, isDefault } = settings
  const menu = useRef<HTMLDetailsElement>(null)
  useEffect(() => {
    const onPointerDown = ({ target }: PointerEvent) => {
      const box = menu.current
      if (box?.open && !(target instanceof Node && box.contains(target))) box.open = false
    }
    document.addEventListener('pointerdown', onPointerDown)
    return () => document.removeEventListener('pointerdown', onPointerDown)
  }, [])
  const row = <K extends 'position' | 'density' | 'theme'>(
    label: string,
    field: K,
    options: readonly (readonly [DevtoolsView[K], string])[],
  ) => (
    <Choice
      label={label}
      options={options}
      value={view[field]}
      onChange={(value) => change({ [field]: value })}
    />
  )
  return (
    <details
      className="owd-menu"
      ref={menu}
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !menu.current?.open) return
        event.stopPropagation()
        menu.current.open = false
        menu.current.querySelector('summary')?.focus()
      }}
    >
      <summary className="owd-icon" aria-label="View" title="View">
        <Icon name="view" />
      </summary>
      <div className="owd-menu-box">
        {row('Dock', 'position', [
          ['left', 'Left'],
          ['bottom', 'Bottom'],
          ['right', 'Right'],
        ])}
        {row('Density', 'density', [
          ['comfortable', 'Comfortable'],
          ['compact', 'Compact'],
        ])}
        {row('Theme', 'theme', [
          ['system', 'System'],
          ['light', 'Light'],
          ['dark', 'Dark'],
        ])}
        <hr />
        <PaneRows panes={view.panes} onPanes={(panes) => change({ panes })} />
        <hr />
        <Toggle label="Focus the path" isOn={view.focus} onChange={(focus) => change({ focus })}>
          Fade steps the selected one is not connected to
        </Toggle>
        <Toggle
          label="Fold child wizards"
          isOn={view.fold}
          onChange={(fold) => change({ fold, folds: {} })}
        />
        <Toggle
          label="Follow the run"
          isOn={view.follow}
          onChange={(follow) => change({ follow })}
        />
        <button type="button" className="owd-reset" disabled={isDefault} onClick={reset}>
          Reset to defaults
        </button>
      </div>
    </details>
  )
}

/** The panes in the order they appear, hidden ones last. */
function PaneRows({
  panes,
  onPanes,
}: {
  readonly panes: readonly DevtoolsPane[]
  readonly onPanes: (panes: readonly DevtoolsPane[]) => void
}): ReactElement {
  const hidden = PANES.filter((pane) => !panes.includes(pane))
  const others = (pane: DevtoolsPane) => panes.filter((one) => one !== pane)
  const place = (pane: DevtoolsPane, at: number) => {
    const next = others(pane)
    next.splice(at, 0, pane)
    onPanes(next)
  }
  return (
    <>
      {[...panes, ...hidden].map((pane) => {
        const at = panes.indexOf(pane)
        const name = PANE_NAMES[pane]
        return (
          <div key={pane} className="owd-menu-row">
            <label>
              <input
                type="checkbox"
                checked={at >= 0}
                // The last pane stays, or the panel would be empty.
                disabled={panes.length === 1 && at === 0}
                onChange={() => (at < 0 ? place(pane, PANES.indexOf(pane)) : onPanes(others(pane)))}
              />
              {name}
            </label>
            <IconButton
              icon="up"
              label={`Move ${name} earlier`}
              isDisabled={at <= 0}
              onPress={() => place(pane, at - 1)}
            />
            <IconButton
              icon="down"
              label={`Move ${name} later`}
              isDisabled={at < 0 || at === panes.length - 1}
              onPress={() => place(pane, at + 1)}
            />
          </div>
        )
      })}
    </>
  )
}

function Toggle({
  label,
  isOn,
  onChange,
  children,
}: {
  readonly label: string
  readonly isOn: boolean
  readonly onChange: (isOn: boolean) => void
  /** A hint. */
  readonly children?: string
}): ReactElement {
  return (
    <label className="owd-menu-row" title={children}>
      {label}
      <input
        type="checkbox"
        role="switch"
        aria-checked={isOn}
        checked={isOn}
        onChange={(event) => onChange(event.target.checked)}
      />
    </label>
  )
}

function Choice<T extends string>({
  label,
  options,
  value,
  onChange,
}: {
  readonly label: string
  readonly options: readonly (readonly [T, string])[]
  readonly value: T
  readonly onChange: (value: T) => void
}): ReactNode {
  const name = useId()
  return (
    <div className="owd-menu-row" role="radiogroup" aria-label={label}>
      {label}
      <span className="owd-choice">
        {options.map(([option, text]) => (
          <label key={option}>
            <input
              type="radio"
              name={name}
              checked={option === value}
              onChange={() => onChange(option)}
            />
            {text}
          </label>
        ))}
      </span>
    </div>
  )
}
