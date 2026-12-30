/** The routes of a workflow. Outcomes chosen on the map narrow the list. */
import type { Route } from '../types'
import { address, go } from './address'
import type { ListActions } from './cases'
import { type FlowInfo, placeOf } from './catalog'
import { endName, endOf, narrow, shortTitles } from './decisions'
import { h, setText } from './dom'
import { createList, type Group } from './list'

const numberOf = (route: Route) => route.id.split('/').at(-1) ?? ''

export function createRoutes(info: FlowInfo, actions: ListActions<Route>) {
  const { routes } = info
  const search = h('input', {
    type: 'search',
    class: 'field',
    placeholder: 'Filter routes',
    'aria-label': 'Filter routes',
    autocomplete: 'off',
    spellcheck: 'false',
    input: () => go({ query: search.value }, { isTyping: true }),
  })
  const names = new Map(routes.map((route) => [endOf(route), endName(info, route)]))
  const end = h('select', {
    class: 'field',
    'aria-label': 'Last step',
    change: () => go({ end: end.value }),
  })
  const remaining = h('p', { class: 'remaining', role: 'status' })
  const clear = h(
    'button',
    {
      type: 'button',
      class: 'button button-line button-small',
      click: () => go({ picks: new Map(), end: '', query: '' }),
    },
    'Clear',
  )
  const list = createList<Route>({
    label: 'Routes',
    empty: 'No route matches. Clear a choice to see more.',
    ...actions,
  })
  const element = h(
    'div',
    { class: 'tests' },
    h('div', { class: 'pane-row pane-row-split' }, search, end),
    h('div', { class: 'pane-row' }, remaining, clear),
    list.element,
  )

  const groupByEnd = (found: readonly Route[]): Group<Route>[] => {
    const groups = new Map<string, Route[]>()
    for (const route of found) {
      const title = endName(info, route)
      groups.set(title, [...(groups.get(title) ?? []), route])
    }
    return [...groups].map(([title, items]) => {
      const short = shortTitles(info, items)
      return {
        title,
        entries: items.map((item) => ({
          item,
          name: `Route ${numberOf(item)}${item.title ? `: ${item.title}` : ''}`,
          text: short.get(item) ?? '',
        })),
      }
    })
  }

  let filter = ''
  const update = () => {
    const now = address()
    const next = JSON.stringify([now.query, now.end, ...now.picks])
    if (next !== filter) {
      filter = next
      const found = narrow(info, now)
      list.fill(groupByEnd(found))
      setText(remaining, `${found.length} of ${routes.length} routes`)
      clear.disabled = !now.query && !now.end && !now.picks.size
      const isEmpty = (key: string) => !narrow(info, { ...now, end: key }).length
      end.replaceChildren(
        h('option', { value: '' }, 'Any last step'),
        ...[...names].map(([key, name]) =>
          h('option', { value: key, disabled: isEmpty(key) }, name),
        ),
      )
      end.value = now.end
    }
    if (search.value !== now.query) search.value = now.query
    list.update((route) => {
      const place = placeOf(route)
      return {
        note: '',
        isCurrent: place === now.item,
        side: !now.other ? '' : place === now.item ? 'A' : place === now.other ? 'B' : '',
      }
    })
  }
  return { element, update, reveal: list.reveal, focus: () => search.focus() }
}
