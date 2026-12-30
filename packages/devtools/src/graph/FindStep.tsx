import type { KeyboardEvent, ReactElement } from 'react'
import { Icon } from '../ui/Icon'

/** Type to keep the matching steps in view. Enter goes from one match to the next. */
export function FindStep({
  text,
  matches,
  total,
  selected,
  onText,
  onGo,
  onLeave,
}: {
  readonly text: string
  readonly matches: readonly string[]
  readonly total: number
  readonly selected: string | null
  readonly onText: (text: string) => void
  readonly onGo: (key: string) => void
  /** Escape was pressed, so the keyboard goes back to the map. */
  readonly onLeave: () => void
}): ReactElement {
  const onKeyDown = (event: KeyboardEvent) => {
    if (event.key === 'Enter') {
      const step = event.shiftKey ? -1 : 1
      const at = selected === null ? -1 : matches.indexOf(selected)
      const from = at < 0 && step < 0 ? 0 : at
      const next = matches[(from + step + matches.length) % matches.length]
      if (next !== undefined) onGo(next)
    } else if (event.key === 'Escape') {
      onText('')
      onLeave()
    } else return
    event.preventDefault()
    event.stopPropagation()
  }
  return (
    <div className="owd-find">
      <Icon name="search" />
      <input
        type="search"
        placeholder="Find a step"
        aria-label="Find a step"
        title="Find a step ( / )"
        value={text}
        onChange={(event) => onText(event.target.value)}
        onKeyDown={onKeyDown}
      />
      <span className="owd-count" aria-live="polite">
        {text.trim() === ''
          ? `${total} ${total === 1 ? 'step' : 'steps'}`
          : `${matches.length} of ${total}`}
      </span>
    </div>
  )
}

const isTyping = (target: EventTarget) =>
  target instanceof HTMLElement &&
  (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))

/** `/` anywhere inside the element moves the keyboard to its find box. */
export function findOnSlash(event: KeyboardEvent<HTMLElement>): void {
  if (event.key !== '/' || event.defaultPrevented || isTyping(event.target)) return
  const input = event.currentTarget.querySelector<HTMLElement>('.owd-find input')
  if (input === null) return
  event.preventDefault()
  input.focus()
}
