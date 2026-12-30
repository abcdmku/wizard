/** The cases of a workflow, on the left of its map. */
import type { Run } from '../types'
import { type Address, address, go, type Show } from './address'
import { type FlowInfo, placeOf } from './catalog'
import { duration, h, mark, setText } from './dom'
import type { Status } from './icons'
import { createList, groupByPrefix } from './list'
import { outcomeOf, tally } from './results'
import { isBusy } from './runner'
import { settings } from './settings'

export interface ListActions<T> {
  readonly choose: (item: T) => void
  readonly compare: (item: T) => void
}

const statusOf = (item: Run): Status => {
  const state = outcomeOf(item)?.state
  if (state === 'passed') return 'done'
  return state ?? 'idle'
}

const FILTERS: readonly (readonly [Show, string])[] = [
  ['all', 'All'],
  ['failed', 'Failed'],
  ['idle', 'Not run'],
]

export function createCases(info: FlowInfo, actions: ListActions<Run>) {
  const { runs } = info
  const search = h('input', {
    type: 'search',
    class: 'field',
    placeholder: 'Filter cases',
    'aria-label': 'Filter cases',
    autocomplete: 'off',
    spellcheck: 'false',
    input: () => go({ query: search.value }, { isTyping: true }),
  })
  const filters = FILTERS.map(([show, label]) => {
    const count = h('span', { class: 'count' })
    const button = h(
      'button',
      { type: 'button', click: () => go({ show }) },
      h('span', {}, label),
      count,
    )
    return { show, count, button }
  })
  const list = createList<Run>({
    label: 'Cases',
    empty: runs.length
      ? 'No case matches.'
      : 'No case runs this workflow yet. e2e/README.md explains how to add one.',
    ...actions,
  })
  const element = h(
    'div',
    { class: 'tests' },
    h('div', { class: 'pane-row' }, search),
    h(
      'div',
      { class: 'pane-row' },
      h(
        'div',
        { class: 'segments', role: 'group', 'aria-label': 'Show' },
        ...filters.map((filter) => filter.button),
      ),
    ),
    list.element,
  )

  const matches = ({ query, show }: Address) => {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    return runs.filter((item) => {
      const state = outcomeOf(item)?.state
      if (show === 'failed' && state !== 'failed') return false
      if (show === 'idle' && state) return false
      if (show === 'all' && !settings().showPassed && state === 'passed') return false
      return words.every((word) => item.title.toLowerCase().includes(word))
    })
  }

  let filter = ''
  let isStale = true
  const update = () => {
    const now = address()
    // Rows must not come and go while cases finish, so a filter waits for the end of the run.
    const next = JSON.stringify([now.query, now.show, settings().showPassed])
    const isFiltered = now.show !== 'all' || !settings().showPassed
    if (next !== filter || (isStale && !isBusy())) {
      filter = next
      list.fill(groupByPrefix(matches(now)))
    }
    isStale = isFiltered && isBusy()
    if (search.value !== now.query) search.value = now.query
    const count = tally(runs)
    const counts = { all: count.total, failed: count.failed, idle: count.idle, gaps: 0 }
    for (const { show, count, button } of filters) {
      setText(count, String(counts[show]))
      mark(button, 'aria-pressed', String(show === now.show))
      mark(button, 'data-alert', show === 'failed' && counts.failed > 0)
    }
    list.update((item) => {
      const outcome = outcomeOf(item)
      const place = placeOf(item)
      return {
        status: statusOf(item),
        note: outcome?.ms ? duration(outcome.ms) : '',
        isCurrent: place === now.item,
        side: !now.other ? '' : place === now.item ? 'A' : place === now.other ? 'B' : '',
      }
    })
  }
  return { element, update, reveal: list.reveal, focus: () => search.focus() }
}
