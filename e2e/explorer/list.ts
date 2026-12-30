/** A list of cases or routes in groups. Arrow keys walk through it, and the map follows. */
import type { Route, Run } from '../types'
import { h, mark, setText } from './dom'
import { iconButton, type Status, statusIcon } from './icons'

export interface Entry<T> {
  readonly item: T
  /** The whole name, for the tooltip and for screen readers. */
  readonly name: string
  /** What tells the row from its neighbours. */
  readonly text: string
}

export interface Group<T> {
  readonly title: string
  readonly entries: readonly Entry<T>[]
}

interface EntryState {
  readonly status?: Status
  /** A short fact at the end of the row. */
  readonly note: string
  readonly isCurrent: boolean
  /** Its side in a comparison. */
  readonly side: 'A' | 'B' | ''
}

interface Options<T> {
  readonly label: string
  readonly empty: string
  readonly choose: (item: T) => void
  readonly compare: (item: T) => void
}

export function createList<T extends Run | Route>({ label, empty, choose, compare }: Options<T>) {
  const element = h('div', { class: 'list', role: 'group', 'aria-label': label })
  let rows: ReturnType<typeof createEntry>[] = []

  const createEntry = ({ item, name, text }: Entry<T>) => {
    const icon = item.kind === 'run' ? statusIcon() : undefined
    const side = h('span', { class: 'letter' })
    const note = h('span', { class: 'list-note' })
    const button = h(
      'button',
      {
        type: 'button',
        class: item.kind === 'run' ? 'list-row' : 'list-row list-row-tall',
        'aria-label': name,
        title: name,
        click: () => choose(item),
      },
      icon ? icon.element : h('span', { class: 'list-number' }, item.id.split('/').at(-1)),
      h('span', { class: 'list-text' }, h('span', {}, text)),
      side,
      note,
    )
    const other = iconButton({
      name: 'compare',
      label: `Compare with ${name}`,
      class: 'list-compare',
      click: () => compare(item),
    })
    other.title = 'Compare on the map (C)'
    other.tabIndex = -1
    const update = (state: EntryState) => {
      icon?.set(state.status ?? 'idle')
      mark(button, 'data-state', state.status)
      mark(button, 'aria-current', state.isCurrent)
      setText(side, state.side)
      setText(note, state.note)
    }
    return { item, button, update, element: h('li', {}, button, other) }
  }

  const fill = (groups: readonly Group<T>[]) => {
    rows = []
    const sections = groups.map(({ title, entries }) => {
      const created = entries.map(createEntry)
      rows.push(...created)
      return h(
        'section',
        {},
        title &&
          h(
            'h3',
            { title },
            h('span', {}, title),
            h('span', { class: 'count' }, String(entries.length)),
          ),
        h('ul', { 'data-grouped': title !== '' }, ...created.map((row) => row.element)),
      )
    })
    element.replaceChildren(...(rows.length ? sections : [h('p', { class: 'empty' }, empty)]))
  }

  const update = (stateOf: (item: T) => EntryState) => {
    for (const row of rows) row.update(stateOf(row.item))
  }

  const reveal = () => {
    const row = rows.find(({ button }) => button.hasAttribute('aria-current'))
    row?.element.scrollIntoView({ block: 'nearest' })
  }

  element.addEventListener('keydown', (event) => {
    const index = rows.findIndex((row) => row.button === document.activeElement)
    const current = rows[index]
    if (!current) return
    if (event.key === 'c' && !event.ctrlKey && !event.metaKey) return compare(current.item)
    const offset = { ArrowDown: 1, ArrowUp: -1 }[event.key]
    const next = offset && rows[index + offset]
    if (!next) return
    event.preventDefault()
    next.button.focus()
    choose(next.item)
  })

  return { element, fill, update, reveal }
}

/**
 * Cases made from a matrix share the first words of their titles. Those words become the title
 * of a group, and each row keeps the part that differs.
 */
export function groupByPrefix(items: readonly Run[]): Group<Run>[] {
  const split = (title: string) => {
    const at = title.lastIndexOf(', ')
    return at < 0 ? ['', title] : [title.slice(0, at), title.slice(at + 2)]
  }
  const groups: { title: string; items: Run[] }[] = []
  for (const item of items) {
    const [prefix = ''] = split(item.title)
    const last = groups.at(-1)
    if (last && prefix && last.title === prefix) last.items.push(item)
    else groups.push({ title: prefix, items: [item] })
  }
  const merged: Group<Run>[] = []
  let singles: Entry<Run>[] = []
  const closeSingles = () => {
    if (singles.length) merged.push({ title: '', entries: singles })
    singles = []
  }
  for (const { title, items } of groups) {
    if (items.length < 2) {
      singles.push(...items.map((item) => ({ item, name: item.title, text: item.title })))
      continue
    }
    closeSingles()
    merged.push({
      title,
      entries: items.map((item) => ({
        item,
        name: item.title,
        text: split(item.title)[1] ?? item.title,
      })),
    })
  }
  closeSingles()
  return merged
}
