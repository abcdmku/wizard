import { readFileSync } from 'node:fs'
import { expect, type Page } from '@playwright/test'
import type { Flow, Run, Tests } from '../types'

const dir = new URL('../.cache/', import.meta.url)
export const catalog: Flow[] = JSON.parse(readFileSync(new URL('catalog.json', dir), 'utf8'))
export const home = new URL('index.html', dir).href
export const runsOf = (flow: Flow) => flow.cases.filter((item) => item.kind === 'run')
export const routesOf = (flow: Flow) => flow.cases.filter((item) => item.kind === 'route')
export const total = catalog.flatMap(runsOf).length

export function caseOf(slug: string, title: string): Run {
  const flow = catalog.find((item) => item.slug === slug)
  const found = flow && runsOf(flow).find((item) => item.title === title)
  if (!found) throw new Error(`Missing case ${title} in ${slug}`)
  return found
}

export const detail = (page: Page) => page.getByRole('complementary', { name: 'Selection' })
export const summary = (page: Page) => page.getByRole('region', { name: 'Summary' })
export const map = (page: Page) => page.getByRole('region', { name: 'Map' })
export const cases = (page: Page) => page.getByRole('group', { name: 'Cases' })
export const table = (page: Page) => page.getByRole('table', { name: 'Workflows' })
export const caseRow = (page: Page, title: string) =>
  cases(page).getByRole('button', { name: title, exact: true })

export async function runEverything(page: Page) {
  await page.goto(home)
  await page.getByRole('button', { name: 'Run all' }).click()
  await expect(page.getByRole('button', { name: 'Run all' })).toBeVisible({ timeout: 30_000 })
}

/** Everything the map says about its steps: their state, and the note beside each. */
export const readMap = (page: Page) =>
  map(page).evaluate((element) => ({
    steps: [...element.querySelectorAll<HTMLElement>('li[data-step]')].map((item) => ({
      step: item.dataset.step ?? '',
      state: item.dataset.state,
      note: item.querySelector('.flow-note')?.textContent ?? '',
      isFaded: item.hasAttribute('data-faded'),
      middle: item.offsetTop + item.offsetHeight / 2,
    })),
    stops: [...element.querySelectorAll<SVGGElement>('.rails .stop')].map(
      (stop) => stop.transform.baseVal.consolidate()?.matrix.f,
    ),
    lines: [...element.querySelectorAll<SVGPathElement>('.track')].map((path) =>
      path.getTotalLength(),
    ),
    lit: [...element.querySelectorAll<SVGPathElement>('.track[data-lit]')].map(
      (path) => path.dataset.track,
    ),
  }))

export const notesOf = async (page: Page) => (await readMap(page)).steps.map((step) => step.note)

declare global {
  interface Window {
    /** Set to false to repair the case that `breakCase` broke. */
    isBroken?: boolean
    copied?: string
    shifts?: string[]
  }
}

/** Make one real case report a wrong result. It passes the first `passes` times. */
export async function breakCase(page: Page, item: Run, message: string, passes = 0) {
  await page.addInitScript(
    ({ module, index, message, passes }) => {
      let tests: Tests | undefined
      let count = 0
      window.isBroken = true
      Object.defineProperty(window, 'tests', {
        get: () => tests,
        set(value: Tests) {
          tests = value
          const recipe = value.suites[module]?.[index]
          if (!recipe) throw new Error('Missing case')
          const run = recipe.run.bind(recipe)
          recipe.run = async () => {
            const result = await run()
            if (window.isBroken && ++count > passes) throw new Error(message)
            return result
          }
        },
      })
    },
    { module: item.module, index: item.index, message, passes },
  )
}

/** Keep what the page copies. A test browser has no clipboard to read. */
export const catchCopies = (page: Page) =>
  page.addInitScript(() => {
    Object.defineProperty(navigator, 'clipboard', {
      value: {
        writeText: async (text: string) => {
          window.copied = text
        },
      },
    })
  })

/** Record everything that moves up or down, also right after a click. */
export async function watchShifts(page: Page) {
  await page.addInitScript(() => {
    const shifts: string[] = []
    window.shifts = shifts
    interface Shift extends PerformanceEntry {
      sources: { node: Node | null; previousRect: DOMRect; currentRect: DOMRect }[]
    }
    new PerformanceObserver((list) => {
      for (const { sources } of list.getEntries() as Shift[])
        for (const { node, previousRect, currentRect } of sources) {
          const moved = Math.round(currentRect.top - previousRect.top)
          // Something that appears or goes away has no height before or after.
          if (!moved || !previousRect.height || !currentRect.height) continue
          const element = node instanceof Element ? node : node?.parentElement
          shifts.push(`${element?.className || element?.tagName} moved ${moved}px`)
        }
    }).observe({ type: 'layout-shift', buffered: true })
  })
  return async (moment: string) => {
    // The browser reports a shift with the frame after it.
    await page.evaluate(
      () => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
    )
    expect(await page.evaluate(() => window.shifts?.splice(0)), moment).toEqual([])
  }
}
