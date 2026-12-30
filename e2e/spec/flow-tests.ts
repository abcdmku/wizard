/** The guarantees that hold for every workflow in the repository. */
import { expect, test } from '@playwright/test'
import type { Flow } from '../types'
import { caseRow, detail, home, map, readMap, routesOf, runsOf } from './support'

// Some workflows have hundreds of routes. Groups can run side by side.
const ROUTES_PER_TEST = 50

export function testFlow(flow: Flow) {
  const { slug, graph, coverage } = flow
  const routes = routesOf(flow)

  test('Map draws every step beside its label, and routes take every choice', async ({ page }) => {
    expect(coverage.missing, 'Declared options that no route takes').toEqual([])
    await page.goto(`${home}#${slug}`)
    await expect(page.getByRole('heading', { level: 1 })).toHaveText(slug)
    const { steps, stops, lines } = await readMap(page)
    expect(steps).toHaveLength(graph.nodes.length)
    expect(stops).toEqual(steps.map((step) => step.middle))
    const hasLines = graph.edges.some((edge) => edge.from !== null && edge.from !== edge.to)
    expect(Math.max(...lines) > 0).toBe(hasLines)
  })

  for (let first = 0; first < routes.length; first += ROUTES_PER_TEST) {
    const last = Math.min(first + ROUTES_PER_TEST, routes.length)
    test(`Routes ${first + 1} to ${last} light their steps and name every choice`, async ({
      page,
    }) => {
      await page.goto(`${home}#${slug}/route/${first + 1}`)
      const list = page.getByRole('group', { name: 'Routes' })
      await expect(list.locator('.list-row')).toHaveCount(routes.length)
      for (const [i, route] of routes.entries()) {
        if (i < first || i >= last) continue
        await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText(
          `Route ${i + 1} of ${routes.length}`,
        )
        const { steps, lit } = await readMap(page)
        const reached = steps.filter((step) => step.state === 'lit').map((step) => step.step)
        expect.soft(reached.sort(), route.id).toEqual([...new Set(route.steps)].sort())
        for (const { step, text } of route.choices) {
          const note = steps.find((item) => item.step === step)?.note.toLowerCase()
          expect.soft(note, route.id).toContain(text.toLowerCase())
        }
        // A step that leads to itself has no line.
        const lines = route.tracks.filter((track) => new Set(track.split(' ')).size > 1)
        expect.soft(lit, route.id).toEqual(expect.arrayContaining(lines))
        if (i + 1 < last) await detail(page).getByRole('button', { name: 'Next route' }).click()
      }
    })
  }

  for (const item of runsOf(flow)) {
    test(`Case ${item.id.split('/').at(-1)}, ${item.title}`, async ({ page }) => {
      await page.goto(`${home}#${slug}`)
      await caseRow(page, item.title).click()
      await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText(item.title)
      const chip = detail(page).locator('.chip')
      await expect(chip).toHaveText(/^(Passed|Failed)$/)
      expect(await chip.innerText(), await detail(page).getByRole('status').innerText()).toBe(
        'Passed',
      )
      // The case left its path on the map, unless the input was refused before a run existed.
      const { steps } = await readMap(page)
      const isRefused = item.title.endsWith('reject before starting')
      expect(steps.some((step) => step.state && step.state !== 'idle')).toBe(!isRefused)
      await expect(map(page).getByText('What happened')).toBeVisible({ visible: !isRefused })
    })
  }
}
