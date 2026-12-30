import { useRouter } from '@tanstack/react-router'
import { Search, X } from 'lucide-react'
import { type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { type SearchGroup, START, searchText, searchTitles } from '../lib/search'

/** Results for what was typed. Titles come first, and the text of the pages follows. */
function useSearch(query: string): readonly SearchGroup[] {
  const [groups, setGroups] = useState<readonly SearchGroup[]>(START)
  const term = query.trim()
  useEffect(() => {
    if (!term) {
      setGroups(START)
      return
    }
    let isStale = false
    void searchTitles(term).then((titles) => {
      if (!isStale) setGroups(titles)
    })
    const timer = setTimeout(async () => {
      const text = await searchText(term)
      if (!isStale) setGroups((last) => [...last.slice(0, 2), text])
    }, 120)
    return () => {
      isStale = true
      clearTimeout(timer)
    }
  }, [term])
  return groups.filter(({ hits }) => hits.length > 0)
}

/** Opens with Ctrl K or `/`. The arrow keys choose, Enter opens. */
export function SearchDialog() {
  const router = useRouter()
  const dialog = useRef<HTMLDialogElement>(null)
  const list = useRef<HTMLDivElement>(null)
  const id = useId()
  const [query, setQuery] = useState('')
  const [active, setActive] = useState(0)
  const groups = useSearch(query)
  const hits = groups.flatMap((group) => group.hits)

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.defaultPrevented || document.querySelector('dialog[open]')) return
      const target = event.target
      const isTyping =
        target instanceof HTMLElement &&
        (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName))
      const isShortcut = (event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k'
      if (!isShortcut && (event.key !== '/' || isTyping)) return
      event.preventDefault()
      dialog.current?.showModal()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [])

  const close = () => dialog.current?.close()
  const open = (url: string) => {
    close()
    if (new URL(url, location.href).origin === location.origin) router.history.push(url)
    else location.assign(url)
  }
  const choose = (index: number) => {
    setActive(index)
    list.current?.querySelector(`[data-index="${index}"]`)?.scrollIntoView({ block: 'nearest' })
  }
  const press = (event: KeyboardEvent) => {
    const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    if (step && hits.length) {
      event.preventDefault()
      choose((active + step + hits.length) % hits.length)
    }
    const hit = hits[active]
    if (event.key === 'Enter' && !event.nativeEvent.isComposing && hit) open(hit.url)
  }

  let index = -1
  return (
    <>
      <button
        type="button"
        onClick={() => dialog.current?.showModal()}
        className="site-search"
        aria-haspopup="dialog"
        aria-label="Search documentation"
      >
        <Search aria-hidden="true" />
        <span>Search docs</span>
        <kbd>Ctrl K</kbd>
      </button>
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: Escape closes a native dialog */}
      <dialog
        ref={dialog}
        aria-label="Search the docs"
        className="search-dialog"
        onClose={() => {
          setQuery('')
          setActive(0)
        }}
        onClick={(event) => event.target === dialog.current && close()}
      >
        <div className="search-body">
          <div className="search-field">
            <Search aria-hidden="true" />
            <input
              value={query}
              role="combobox"
              aria-expanded="true"
              aria-controls={`${id}-list`}
              aria-activedescendant={hits[active] ? `${id}-${active}` : undefined}
              aria-label="Search documentation"
              placeholder="Search docs and flows"
              onChange={(event) => {
                setQuery(event.target.value)
                setActive(0)
              }}
              onKeyDown={press}
            />
            <button type="button" className="site-tool" aria-label="Close search" onClick={close}>
              <X aria-hidden="true" />
            </button>
          </div>
          <div className="search-results" id={`${id}-list`} role="listbox" ref={list}>
            {groups.map(({ title, hits }) => (
              // biome-ignore lint/a11y/useSemanticElements: a fieldset cannot sit in a listbox
              <div key={title} role="group" aria-label={title}>
                <h2>{title}</h2>
                {hits.map((hit) => {
                  index += 1
                  const own = index
                  return (
                    <a
                      key={hit.url + hit.title}
                      id={`${id}-${own}`}
                      data-index={own}
                      role="option"
                      tabIndex={-1}
                      aria-selected={own === active}
                      href={hit.url}
                      onPointerMove={() => own !== active && setActive(own)}
                      onClick={(event) => {
                        if (event.metaKey || event.ctrlKey || event.shiftKey) return
                        event.preventDefault()
                        open(hit.url)
                      }}
                    >
                      <strong>{hit.title}</strong>
                      <span>{hit.about}</span>
                      {hit.excerpt && (
                        <p
                          // biome-ignore lint/security/noDangerouslySetInnerHtml: Pagefind excerpts come from our own prerendered pages.
                          dangerouslySetInnerHTML={{ __html: hit.excerpt }}
                        />
                      )}
                    </a>
                  )
                })}
              </div>
            ))}
            {hits.length === 0 && <p className="search-none">Nothing matches this search.</p>}
          </div>
          <footer aria-hidden="true">
            <kbd>↑</kbd>
            <kbd>↓</kbd> to choose
            <kbd>Enter</kbd> to open
          </footer>
        </div>
      </dialog>
    </>
  )
}
