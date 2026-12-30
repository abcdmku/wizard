import { Search } from 'lucide-react'
import { useEffect, useRef } from 'react'

/** Type to keep matching steps in view. Enter goes from one match to the next. */
export function FindStep({
  query,
  matches,
  total,
  selected,
  onQuery,
  onSelect,
}: {
  readonly query: string
  readonly matches: readonly string[]
  readonly total: number
  readonly selected: string | null
  readonly onQuery: (query: string) => void
  readonly onSelect: (key: string) => void
}) {
  const input = useRef<HTMLInputElement>(null)
  useEffect(() => {
    // `/` finds a step here. It is taken before the site search sees it.
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target
      const isTyping =
        target instanceof HTMLElement &&
        (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
      if (event.key !== '/' || isTyping || document.querySelector('dialog[open]')) return
      event.preventDefault()
      input.current?.focus()
    }
    window.addEventListener('keydown', onKeyDown, true)
    return () => window.removeEventListener('keydown', onKeyDown, true)
  }, [])
  const goOn = (step: 1 | -1) => {
    const at = matches.indexOf(selected ?? '')
    const next = matches[(at + step + matches.length) % matches.length]
    if (next) onSelect(next)
  }
  return (
    <div className="find-step">
      <Search aria-hidden="true" />
      <input
        ref={input}
        type="search"
        value={query}
        placeholder="Find a step"
        aria-label="Find a step"
        aria-describedby="find-step-count"
        onChange={(event) => onQuery(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') goOn(event.shiftKey ? -1 : 1)
          if (event.key === 'Escape') {
            onQuery('')
            input.current?.blur()
          }
        }}
      />
      <span id="find-step-count" aria-live="polite">
        {query.trim() ? `${matches.length} of ${total}` : `${total} steps`}
      </span>
    </div>
  )
}
