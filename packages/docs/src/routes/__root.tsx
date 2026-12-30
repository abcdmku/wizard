import sansFont from '@fontsource-variable/geist/files/geist-latin-wght-normal.woff2?url'
import monoFont from '@fontsource-variable/geist-mono/files/geist-mono-latin-wght-normal.woff2?url'
import { createRootRoute, HeadContent, Link, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { SiteHeader } from '../components/site-header'
import { site, withBase } from '../lib/site'
import { holdBootScript } from '../lib/use-stored'
import globalCss from '../styles/global.css?url'
import { ThemeProvider, themeBootScript } from '../theme/theme-provider'

export const Route = createRootRoute({
  head: () => ({
    meta: [
      { charSet: 'utf-8' },
      { name: 'viewport', content: 'width=device-width, initial-scale=1' },
      { title: `${site.name} | ${site.tagline}` },
      { name: 'description', content: site.description },
      { property: 'og:site_name', content: site.name },
      { property: 'og:image', content: site.shareImage },
      { property: 'og:image:alt', content: site.tagline },
      { name: 'twitter:card', content: 'summary_large_image' },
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
      { rel: 'icon', type: 'image/svg+xml', href: withBase('/brand/favicon.svg') },
      { rel: 'apple-touch-icon', href: withBase('/brand/touch-icon.png') },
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
