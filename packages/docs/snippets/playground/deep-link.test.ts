import { createElement } from 'react'
import { renderToStaticMarkup } from 'react-dom/server'
import { expect, it, vi } from 'vitest'
import { PlaygroundPage } from '../../src/components/playground/playground-page'
import { samples } from '../../src/components/playground/samples'

const query = vi.hoisted(() => ({ example: '' }))
vi.mock('@tanstack/react-router', () => ({
  useSearch: () => query,
  useNavigate: () => () => undefined,
}))
vi.mock('../../src/components/site-header', () => ({ SiteHeader: () => null }))
vi.mock('../../src/components/playground/code-editor', () => ({ CodeEditor: () => null }))
vi.mock('../../src/theme/theme-provider', () => ({ useTheme: () => ({ resolvedTheme: 'light' }) }))

const page = () => renderToStaticMarkup(createElement(PlaygroundPage))

it('hydrates every playground link from the same static page before loading the example', () => {
  const initial = page()
  query.example = '09-mermaid'
  expect(page()).toBe(initial)
})

it('draws the map of the first example into the static page', () => {
  expect(page()).toContain('<strong>Await shipment</strong>')
})

it('keeps the example ids that the docs link to', () => {
  expect(samples.map(({ id }) => id).sort()).toEqual([
    '01-happy-path',
    '02-recoverable-failure',
    '03-non-recoverable-compensation',
    '04-resume-from-snapshot',
    '05-external-events',
    '06-nested-wizard',
    '07-dag-pipeline',
    '09-mermaid',
    '11-order-workflow',
  ])
})
