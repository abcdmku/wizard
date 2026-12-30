import { MDXProvider } from '@mdx-js/react'
import { mdxComponents } from '../mdx/mdx-components'
import { SiteFooter } from '../site-footer'
import { SiteHeader } from '../site-header'
import OrderCode from './code/order.mdx'
import { Hero } from './hero'
import { RunWindow } from './run-window'
import { Failures, Features, Packages, Review } from './sections'

export function Landing() {
  return (
    <>
      <SiteHeader />
      <MDXProvider components={mdxComponents}>
        <main className="landing">
          <Hero />
          <RunWindow>
            <OrderCode />
          </RunWindow>
          <Features />
          <Failures />
          <Review />
          <Packages />
        </main>
      </MDXProvider>
      <SiteFooter />
    </>
  )
}
