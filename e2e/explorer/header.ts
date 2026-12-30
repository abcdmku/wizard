/** The top of every page: where you are, and the way to anything else. */
import { h, setText } from './dom'
import { icon } from './icons'
import { createMenu } from './menu'

export function createHeader(openSearch: () => void) {
  const place = h('h1', {})
  const slash = h('span', { class: 'crumb-slash', 'aria-hidden': 'true' }, '/')
  const home = h('a', { href: '#', class: 'crumb' }, 'Workflow tests')
  const element = h(
    'header',
    { class: 'top' },
    h(
      'a',
      { href: '#', class: 'brand', 'aria-label': 'All workflows' },
      h('img', { src: 'symbol.svg', width: 24, height: 24, alt: '' }),
    ),
    h('nav', { class: 'crumbs', 'aria-label': 'Place' }, home, slash, place),
    h(
      'button',
      {
        type: 'button',
        class: 'search-button',
        click: openSearch,
        'aria-label': 'Search',
        'aria-keyshortcuts': 'Control+K',
      },
      icon('search'),
      h('span', {}, 'Search'),
      h('kbd', {}, 'Ctrl K'),
    ),
    createMenu(),
  )
  const update = (slug: string) => {
    setText(place, slug || 'Workflow tests')
    home.hidden = slash.hidden = !slug
  }
  return { element, update }
}
