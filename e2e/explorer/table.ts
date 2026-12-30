/** The workflows as a dense table: one row each, one tick per case. */
import { address, type Column, formatAddress, go, HOME, type Show } from './address'
import { type FlowInfo, flows } from './catalog'
import { reachOf } from './coverage'
import { duration, h, mark, setText } from './dom'
import { statusIcon } from './icons'
import { createMini } from './rails'
import { outcomeOf, phaseOf, type Tally, tally } from './results'
import { isBusy } from './runner'

const COLUMNS: readonly { name: Column; label: string; isNumber?: boolean }[] = [
  { name: 'name', label: 'Workflow' },
  { name: 'order', label: 'Map' },
  { name: 'cases', label: 'Cases' },
  { name: 'routes', label: 'Routes', isNumber: true },
  { name: 'coverage', label: 'Coverage' },
  { name: 'time', label: 'Time', isNumber: true },
]

interface Facts {
  readonly count: Tally
  readonly percent: number
}

const factsOf = (info: FlowInfo): Facts => {
  const { isEmpty, percent } = reachOf(info)
  return { count: tally(info.runs), percent: isEmpty ? 0 : percent }
}

function createRow(info: FlowInfo) {
  const { flow, runs, routes } = info
  const { slug, graph } = flow
  const about = graph.description ?? graph.name
  const icon = statusIcon()
  const mini = createMini(info, 160, 26)
  const ticks = runs.map((item) => ({ item, element: h('i', { title: item.title }) }))
  const cases = h('span', { class: 'cases-count' })
  const bar = h('span', { class: 'meter' })
  const percent = h('span', {})
  const time = h('td', { class: 'number' })
  const element = h(
    'tr',
    {},
    h(
      'td',
      { class: 'cell-name' },
      h(
        'div',
        {},
        icon.element,
        h(
          'div',
          {},
          h('a', { href: formatAddress({ ...HOME, slug }) }, slug),
          h('p', { title: about }, about),
        ),
      ),
    ),
    h('td', { class: 'cell-map' }, mini.element),
    h(
      'td',
      { class: 'cell-cases' },
      h('span', { class: 'ticks', 'aria-hidden': 'true' }, ...ticks.map((tick) => tick.element)),
      cases,
    ),
    h('td', { class: 'number' }, String(routes.length)),
    h('td', { class: 'cell-coverage' }, bar, percent),
    time,
  )
  const update = () => {
    const { count, percent: covered } = factsOf(info)
    const phase = phaseOf(count)
    icon.set(phase === 'idle' ? 'idle' : phase)
    mark(element, 'data-phase', phase)
    for (const tick of ticks) mark(tick.element, 'data-state', outcomeOf(tick.item)?.state)
    setText(cases, count.failed ? `${count.failed} failed` : `${count.passed} of ${count.total}`)
    bar.style.setProperty('--part', `${covered}%`)
    setText(percent, `${covered}%`)
    setText(time, count.ms ? duration(count.ms) : '')
    const { isEmpty, path } = reachOf(info)
    mini.show({ path: isEmpty ? undefined : path })
  }
  return { info, element, update }
}

const compareBy: Record<Column, (a: FlowInfo, b: FlowInfo) => number> = {
  order: () => 0,
  name: (a, b) => a.flow.slug.localeCompare(b.flow.slug),
  // Failures first, then the largest suites.
  cases: (a, b) =>
    factsOf(a).count.failed - factsOf(b).count.failed || a.runs.length - b.runs.length,
  routes: (a, b) => a.routes.length - b.routes.length,
  coverage: (a, b) => factsOf(a).percent - factsOf(b).percent,
  time: (a, b) => factsOf(a).count.ms - factsOf(b).count.ms,
}

const SHOWS: readonly (readonly [Show, string, (facts: Facts) => boolean])[] = [
  ['all', 'All', () => true],
  ['failed', 'Failed', ({ count }) => count.failed > 0],
  ['idle', 'Not run', ({ count }) => count.idle > 0],
  ['gaps', 'Gaps', ({ percent }) => percent < 100],
]

export function createTable() {
  const rows = new Map(flows.map((info) => [info, createRow(info)]))
  const search = h('input', {
    type: 'search',
    class: 'field',
    placeholder: 'Filter workflows',
    'aria-label': 'Filter workflows',
    'aria-keyshortcuts': '/',
    autocomplete: 'off',
    spellcheck: 'false',
    input: () => go({ query: search.value }, { isTyping: true }),
  })
  const shows = SHOWS.map(([show, label, matches]) => {
    const count = h('span', { class: 'count' })
    const button = h(
      'button',
      { type: 'button', click: () => go({ show }) },
      h('span', {}, label),
      count,
    )
    return { show, matches, count, button }
  })
  /** Press once for one direction, again for the other, and a third time for the usual order. */
  const sortBy = (sort: Column) => {
    const now = address()
    const startsDescending = sort !== 'name'
    if (now.sort !== sort) return go({ sort, isDescending: startsDescending })
    if (now.isDescending === startsDescending) return go({ isDescending: !startsDescending })
    go({ sort: 'order', isDescending: false })
  }
  const heads = COLUMNS.map(({ name, label, isNumber }) => {
    const element = h(
      'th',
      { scope: 'col', class: isNumber ? 'number' : undefined },
      name === 'order' ? label : h('button', { type: 'button', click: () => sortBy(name) }, label),
    )
    return { name, element }
  })
  const body = h('tbody', {})
  const empty = h('p', { class: 'empty', hidden: true }, 'No workflow matches.')
  const scroller = h(
    'div',
    { class: 'table-scroll' },
    h(
      'table',
      { 'aria-label': 'Workflows' },
      h('colgroup', {}, ...COLUMNS.map(({ name }) => h('col', { class: `col-${name}` }))),
      h('thead', {}, h('tr', {}, ...heads.map((head) => head.element))),
      body,
    ),
    empty,
  )
  const element = h(
    'section',
    { class: 'pane table-pane', 'aria-label': 'Workflows' },
    h(
      'div',
      { class: 'table-tools' },
      search,
      h(
        'div',
        { class: 'segments', role: 'group', 'aria-label': 'Show' },
        ...shows.map((show) => show.button),
      ),
    ),
    scroller,
  )

  const arrange = () => {
    const { query, show, sort, isDescending } = address()
    const words = query.toLowerCase().split(/\s+/).filter(Boolean)
    const isShown = shows.find((item) => item.show === show)?.matches ?? (() => true)
    const found = flows.filter((info) => {
      const { slug, graph } = info.flow
      const text = `${slug} ${graph.name} ${graph.description}`.toLowerCase()
      return words.every((word) => text.includes(word)) && isShown(factsOf(info))
    })
    found.sort((a, b) => compareBy[sort](a, b) * (isDescending ? -1 : 1))
    body.replaceChildren(...found.flatMap((info) => rows.get(info)?.element ?? []))
    empty.hidden = found.length > 0
  }

  let arranged = ''
  let isStale = false
  const update = () => {
    const { query, show, sort, isDescending } = address()
    const next = JSON.stringify([query, show, sort, isDescending])
    // Results change the order and the filter, but rows only move when the run is over.
    const depends = show !== 'all' || ['cases', 'coverage', 'time'].includes(sort)
    if (next !== arranged || (isStale && !isBusy())) {
      arranged = next
      arrange()
    }
    isStale = depends && isBusy()
    if (search.value !== query) search.value = query
    const all = flows.map(factsOf)
    for (const item of shows) {
      const count = all.filter(item.matches).length
      setText(item.count, String(count))
      mark(item.button, 'aria-pressed', String(item.show === show))
      mark(item.button, 'data-alert', item.show === 'failed' && count > 0)
    }
    for (const { name, element: head } of heads)
      mark(
        head,
        'aria-sort',
        name === sort && name !== 'order' ? (isDescending ? 'descending' : 'ascending') : undefined,
      )
  }
  const updateRows = (changed: Iterable<FlowInfo>) => {
    for (const info of changed) rows.get(info)?.update()
  }
  updateRows(flows)
  return { element, update, updateRows, focus: () => search.focus() }
}
