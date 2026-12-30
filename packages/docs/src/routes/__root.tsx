import sansFont from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url'
import monoFont from '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url'
import { createRootRoute, HeadContent, Link, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { SiteHeader } from '../components/site-header'
import { site } from '../lib/site'
import { holdBootScript } from '../lib/use-stored'
import globalCss from '../styles/global.css?url'
import { ThemeProvider, themeBootScript } from '../theme/theme-provider'

const FAVICON =
  'data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 viewBox=%220 -6 40 40%22><rect y=%22-6%22 width=%2240%22 height=%2240%22 fill=%22%230a0a0a%22 rx=%228%22/><path d=%22M7 6l7 16h1l5-11 5 11h1l7-16%22 fill=%22none%22 stroke=%22white%22 stroke-width=%225%22 stroke-linejoin=%22round%22 stroke-linecap=%22round%22/></svg>'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: `${site.name} | TypeScript workflows` },
      { name: 'description', content: site.description },
    ],
    links: [
      // Both fonts are on every page. Loading them first avoids a swap after the text is drawn.
      ...[sansFont, monoFont].map((href) => ({
        rel: 'preload',
        as: 'font',
        type: 'font/woff2',
        crossOrigin: 'anonymous' as const,
        href,
      })),
      { rel: 'stylesheet', href: globalCss },
      { rel: 'icon', href: FAVICON },
    ],
    scripts: [{ children: themeBootScript + holdBootScript }],
  }),
  shellComponent: RootDocument,
  notFoundComponent: NotFound,
})

function RootDocument({ children }: { readonly children: ReactNode }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <ThemeProvider>{children}</ThemeProvider>
        <Scripts />
      </body>
    </html>
  )
}

function NotFound() {
  return (
    <>
      <SiteHeader />
      <main className="not-found">
        <h1>Page not found</h1>
        <p>There is no page at this address. It may have moved.</p>
        <div>
          <Link to="/$" params={{ _splat: 'getting-started' }} className="button">
            Read the quickstart
          </Link>
          <Link to="/" className="button button-line">
            Go home
          </Link>
        </div>
      </main>
    </>
  )
}
