/** Type a few words, press Enter. Finds workflows, steps, events, cases and routes. */
import { formatAddress, go, HOME, parseAddress } from './address'
import { flows, placeOf } from './catalog'
import { h, plural, setText } from './dom'

interface Entry {
  readonly href: string
  readonly name: string
  readonly about: string
  readonly words: string
}

const LIMIT = 40

function readEntries(): readonly Entry[] {
  const link = (slug: string, item = '', step = '') => formatAddress({ ...HOME, slug, item, step })
  const found = [
    ...flows.map(({ flow: { slug, graph } }) => ({
      href: link(slug),
      name: slug,
      about: graph.description ?? graph.name,
      more: graph.name,
    })),
    ...flows.flatMap(({ flow: { slug }, steps, titles }) =>
      [...steps].map(([key, step]) => ({
        href: link(slug, '', key),
        name: titles.get(key) ?? step.id,
        about: `Step in ${slug}`,
        more: [step.id, step.description, ...(step.waitsFor ?? [])].join(' '),
      })),
    ),
    ...flows.flatMap(({ flow: { slug }, runs }) =>
      runs.map((item) => ({
        href: link(slug, placeOf(item)),
        name: item.title,
        about: `Case in ${slug}`,
        more: '',
      })),
    ),
    ...flows.flatMap(({ flow: { slug }, routes }) =>
      routes.flatMap((route, i) =>
        route.title
          ? {
              href: link(slug, placeOf(route)),
              name: route.title,
              about: `Route ${i + 1} in ${slug}`,
              more: '',
            }
          : [],
      ),
    ),
  ]
  return found.map(({ more, ...entry }) => ({
    ...entry,
    words: `${entry.name} ${entry.about} ${more}`.toLowerCase(),
  }))
}

export function createSearch() {
  // Hundreds of routes are read when someone searches, not before the first paint.
  let entries: readonly Entry[] | undefined
  const find = (query: string): readonly Entry[] => {
    entries ??= readEntries()
    const terms = query.toLowerCase().split(/\s+/).filter(Boolean)
    if (!terms.length) return entries.slice(0, flows.length)
    return entries.filter(({ words }) => terms.every((term) => words.includes(term)))
  }
  const input = h('input', {
    type: 'search',
    role: 'combobox',
    placeholder: 'Workflow, step, event, case or route',
    autocomplete: 'off',
    spellcheck: 'false',
    'aria-label': 'Search workflows and cases',
    'aria-controls': 'results',
    'aria-expanded': 'true',
  })
  const list = h('ul', { id: 'results', role: 'listbox', 'aria-label': 'Results' })
  const count = h('p', { role: 'status' })
  const dialog = h(
    'dialog',
    { class: 'search', 'aria-label': 'Search' },
    h('div', { class: 'search-top' }, input, h('kbd', {}, 'Esc')),
    list,
    count,
  )
  let shown: readonly Entry[] = []
  let active = 0

  const mark = (index: number) => {
    active = Math.max(0, Math.min(shown.length - 1, index))
    for (const [i, option] of [...list.children].entries()) {
      option.setAttribute('aria-selected', String(i === active))
      if (i === active) option.scrollIntoView({ block: 'nearest' })
    }
    if (shown.length) input.setAttribute('aria-activedescendant', `result-${active}`)
    else input.removeAttribute('aria-activedescendant')
  }
  const choose = (index: number) => {
    const target = shown[index]
    if (!target) return
    dialog.close()
    go(parseAddress(target.href))
  }
  const update = () => {
    const found = find(input.value)
    shown = found.slice(0, LIMIT)
    list.replaceChildren(
      ...shown.map(({ name, about }, i) =>
        h(
          'li',
          {
            id: `result-${i}`,
            role: 'option',
            click: () => choose(i),
            pointermove: () => active !== i && mark(i),
          },
          h('strong', { title: name }, name),
          h('span', { title: about }, about),
        ),
      ),
    )
    const query = input.value.trim()
    setText(
      count,
      !found.length
        ? `Nothing matches “${query}”. Try a workflow, a step, an event or an outcome.`
        : query
          ? `${found.length === 1 ? '1 match' : `${found.length} matches`}${found.length > LIMIT ? `, showing the first ${LIMIT}` : ''}`
          : plural(flows.length, 'workflow'),
    )
    mark(0)
  }
  input.addEventListener('input', update)
  input.addEventListener('keydown', (event) => {
    if (event.key === 'ArrowDown') mark(active + 1)
    else if (event.key === 'ArrowUp') mark(active - 1)
    else if (event.key === 'Enter') choose(active)
    else return
    event.preventDefault()
  })
  // A click on the backdrop lands on the dialog itself.
  dialog.addEventListener('click', (event) => {
    if (event.target === dialog) dialog.close()
  })
  document.body.append(dialog)

  const open = () => {
    if (dialog.open) return
    input.value = ''
    update()
    dialog.showModal()
    input.focus()
  }
  document.addEventListener('keydown', (event) => {
    if (event.key !== 'k' || !(event.ctrlKey || event.metaKey)) return
    event.preventDefault()
    open()
  })
  return open
}
