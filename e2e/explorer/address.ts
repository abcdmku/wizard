/**
 * The state of the page as a link: `#refund/run/3?with=run/5&step=pay`. Whoever opens the link
 * sees the same workflow, case, filters and comparison.
 */

type ListName = 'cases' | 'routes'
export type Show = 'all' | 'failed' | 'idle' | 'gaps'
export type Column = 'order' | 'name' | 'cases' | 'routes' | 'coverage' | 'time'

export interface Address {
  readonly slug: string
  /** `run/3` or `route/40`. Empty when the whole workflow is on the map. */
  readonly item: string
  /** The case or route that `item` is compared with. */
  readonly other: string
  /** A step, by its `stopKey`. */
  readonly step: string
  readonly list: ListName
  readonly query: string
  readonly show: Show
  /** The outcome chosen at each decision, by `stopKey`. */
  readonly picks: ReadonlyMap<string, string>
  /** The last step a route may have. */
  readonly end: string
  /** Child wizards folded into one row, by the `stopKey` of the step that runs them. */
  readonly folded: ReadonlySet<string>
  readonly sort: Column
  readonly isDescending: boolean
}

export const HOME: Address = {
  slug: '',
  item: '',
  other: '',
  step: '',
  list: 'cases',
  query: '',
  show: 'all',
  picks: new Map(),
  end: '',
  folded: new Set(),
  sort: 'order',
  isDescending: false,
}

const SHOWS: readonly Show[] = ['all', 'failed', 'idle', 'gaps']
const COLUMNS: readonly Column[] = ['order', 'name', 'cases', 'routes', 'coverage', 'time']

/** `["fulfil","label"]` becomes `fulfil/label`. */
const stepText = (key: string) =>
  (JSON.parse(key) as string[]).map((id) => encodeURIComponent(id)).join('/')
const stepKey = (text: string) => JSON.stringify(text.split('/').map(decodeURIComponent))

export function formatAddress(address: Address): string {
  const { slug, item, other, step, list, query, show, picks, end, folded, sort } = address
  const params = new URLSearchParams()
  if (other) params.set('with', other)
  if (step) params.set('step', stepText(step))
  // The selected item already says which list it is in.
  if (list !== listOf(item)) params.set('list', list)
  if (query) params.set('q', query)
  if (show !== 'all') params.set('show', show)
  for (const [key, text] of picks) params.append('pick', `${stepText(key)}~${text}`)
  if (end) params.set('end', stepText(end))
  for (const key of folded) params.append('fold', stepText(key))
  if (sort !== 'order') params.set('sort', address.isDescending ? `-${sort}` : sort)
  const search = params.toString().replaceAll('%2F', '/').replaceAll('%7E', '~')
  return `#${slug}${item ? `/${item}` : ''}${search ? `?${search}` : ''}`
}

const listOf = (item: string): ListName => (item.startsWith('route/') ? 'routes' : 'cases')

export function parseAddress(hash: string): Address {
  const [path = '', search = ''] = hash.replace(/^#/, '').split(/\?(.*)/s)
  const [, slug = '', item = ''] = /^([^/]*)\/?(.*)$/.exec(path) ?? []
  try {
    const params = new URLSearchParams(search)
    const step = (name: string) => {
      const text = params.get(name)
      return text ? stepKey(text) : ''
    }
    const picks = params.getAll('pick').map((pick): [string, string] => {
      const [at = '', text = ''] = pick.split(/~(.*)/s)
      return [stepKey(at), text]
    })
    const order = params.get('sort') ?? ''
    const list = params.get('list')
    return {
      slug,
      item,
      other: params.get('with') ?? '',
      step: step('step'),
      list: list === 'cases' || list === 'routes' ? list : listOf(item),
      query: params.get('q') ?? '',
      show: SHOWS.find((show) => show === params.get('show')) ?? 'all',
      picks: new Map(picks),
      end: step('end'),
      folded: new Set(params.getAll('fold').map(stepKey)),
      sort: COLUMNS.find((column) => column === order.replace('-', '')) ?? 'order',
      isDescending: order.startsWith('-'),
    }
  } catch {
    // Someone cut the link short. The workflow is still worth opening.
    return { ...HOME, slug, item }
  }
}

let current = parseAddress(location.hash)
let listener = (_address: Address) => {}

export const address = () => current

/** Change part of the address. Choosing something is a step that Back undoes. Typing is not. */
export function go(next: Partial<Address>, { isTyping = false } = {}) {
  const before = formatAddress(current)
  current = { ...current, ...next }
  const after = formatAddress(current)
  if (after === before) return
  history[isTyping ? 'replaceState' : 'pushState'](null, '', after)
  listener(current)
}

export function onAddress(next: (address: Address) => void) {
  listener = next
  // Fires for Back, Forward and every link on the page.
  addEventListener('popstate', () => {
    current = parseAddress(location.hash)
    listener(current)
  })
}
