import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export function getRouter() {
  let hydrating = typeof window !== 'undefined'
  return createRouter({
    routeTree,
    defaultPreload: 'intent',
    scrollRestoration: ({ location }) => {
      // The prerendered HTML restores the window before hydration. Don't undo a swipe
      // since then. Keep anchor navigation and subsequent history restoration intact.
      if (!hydrating) return true
      hydrating = false
      if (location.hash || window.scrollY === 0) return true
      // The router only saves targets it saw scroll after mounting.
      document.dispatchEvent(new Event('scroll'))
      return false
    },
  })
}
