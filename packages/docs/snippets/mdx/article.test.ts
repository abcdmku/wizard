import { type ElementType, createElement as h } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it } from 'vitest'
import { mdxComponents } from '../../src/components/mdx/mdx-components'

function component(name: 'h2' | 'h3' | 'pre' | 'table' | 'Tabs'): ElementType {
  return (mdxComponents[name] ?? name) as ElementType
}

it('adds permalinks without adding text to the table of contents', () => {
  for (const tag of ['h2', 'h3'] as const) {
    const heading = component(tag)
    const html = renderToStaticMarkup(h(heading, { id: 'run-events' }, 'Run events'))
    expect(html).toContain('href="#run-events"')
    expect(html).toContain('aria-label="Link to run events"')
    expect(html.replace(/<[^>]*>/g, '')).toBe('Run events')
    expect(renderToStaticMarkup(h(heading, null, 'Intro'))).not.toContain('href=')
  }
})

it('keeps the copy control outside the copyable shell text', () => {
  const command = 'npm install @openwizard/core'
  const html = renderToStaticMarkup(
    h(component('pre'), { 'data-language': 'sh' }, h('code', null, command)),
  )
  expect(html).toContain(`<code>${command}</code></pre>`)
  expect(html).toContain('aria-label="Copy code"')
})

it('gives wide tables a scroll container while preserving native table semantics', () => {
  const html = renderToStaticMarkup(h(component('table'), null, h('tbody')))
  expect(html).toContain('<div class="article-table"><table><tbody></tbody></table></div>')
})

it('associates the selected example with its tab and keeps other tabs out of the tab order', () => {
  const html = renderToStaticMarkup(
    h(component('Tabs'), { items: ['TypeScript', 'JavaScript'] }, 'Typed', 'Plain'),
  )
  expect(html).toContain('role="tabpanel"')
  const panel = html.match(/aria-controls="([^"]+)"/)?.[1]
  expect(html).toContain(`id="${panel}"`)
  expect(html).toContain('tabindex="-1"')
  expect(html).toContain('Typed')
  expect(html).not.toContain('Plain')
})
