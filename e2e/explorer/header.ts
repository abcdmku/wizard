/** The top of every page: where you are, and the way to anything else. */
import { h, setText, svg } from './dom'
import { icon } from './icons'
import { createMenu } from './menu'

const mark = () =>
  svg(
    'svg',
    {
      viewBox: '0 0 40 28',
      width: 25,
      height: 18,
      fill: 'none',
      stroke: 'currentColor',
      'aria-hidden': 'true',
    },
    svg('path', {
      d: 'M5 5l8 17h1l6-12 6 12h1l8-17',
      'stroke-width': 4,
      'stroke-linejoin': 'round',
    }),
    svg('circle', { cx: 5, cy: 5, r: 3.2, 'stroke-width': 3, class: 'mark-start' }),
    svg('circle', { cx: 35, cy: 5, r: 4.2, fill: 'currentColor', stroke: 'none' }),
  )

export function createHeader(openSearch: () => void) {
  const place = h('h1', {})
  const slash = h('span', { class: 'crumb-slash', 'aria-hidden': 'true' }, '/')
  const home = h('a', { href: '#', class: 'crumb' }, 'Workflow tests')
  const element = h(
    'header',
    { class: 'top' },
    h('a', { href: '#', class: 'brand', 'aria-label': 'All workflows' }, mark()),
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
