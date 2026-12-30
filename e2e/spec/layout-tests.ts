/** Nothing moves unless the reader asks, settings last, and a phone shows one pane at a time. */
import { expect, type Page, test } from '@playwright/test'
import {
  breakCase,
  caseOf,
  caseRow,
  detail,
  home,
  map,
  summary,
  total,
  watchShifts,
} from './support'

const broken = caseOf('refund', 'Request 99, policy approval, attempt 3')

/** Wide screens show every pane, so there is nothing to choose. */
async function openPane(page: Page, name: string) {
  const button = page.getByRole('navigation', { name: 'Panes' }).getByRole('button', { name })
  if (await button.isVisible()) await button.click()
}

const SIZES = [
  { name: 'a desktop', width: 1440, height: 900 },
  { name: 'a phone', width: 390, height: 844 },
]

export function testLayout() {
  for (const { name, ...viewport } of SIZES)
    test.describe(`On ${name}`, () => {
      test.use({ viewport, contextOptions: { reducedMotion: 'no-preference' } })

      test('Nothing moves up or down during a full run with a failure', async ({ page }) => {
        const expectStill = await watchShifts(page)
        await breakCase(page, broken, 'Expected 1 refund\nReceived 2')
        await page.goto(home)
        await expectStill('load')
        await page.getByRole('button', { name: 'Run all' }).click()
        await expect(summary(page).getByRole('link')).toBeVisible()
        await expect(page.getByRole('button', { name: 'Run all' })).toBeVisible({ timeout: 30_000 })
        await expectStill('run all')
        await page.evaluate(() => {
          window.isBroken = false
        })
        await page.getByRole('button', { name: 'Rerun failed' }).click()
        await expect(summary(page).getByRole('status')).toHaveText(`All ${total} cases passed.`)
        await expectStill('rerun')
      })

      test('Nothing moves up or down while a reader works through a workflow', async ({ page }) => {
        const expectStill = await watchShifts(page)
        await page.goto(`${home}#refund`)
        await expectStill('load')
        await page.getByRole('button', { name: 'Run 12 cases' }).click()
        await expect(page.getByText('12 of 12 passed')).toBeVisible()
        await expectStill('run')
        await caseRow(page, 'Request 900, manager approval, attempt 2').click()
        await expectStill('select')
        await page.getByRole('combobox', { name: 'Replay speed' }).selectOption('4x')
        await page.getByRole('button', { name: 'Play', exact: true }).click()
        await expect(page.getByRole('button', { name: 'Pause' })).toBeVisible()
        await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
        await expectStill('replay')
        await map(page).getByRole('button', { name: /^Pay/ }).click()
        await expectStill('select a step')
        await page.keyboard.press('Escape')
        await openPane(page, 'Tests')
        await caseRow(page, 'Request 99, policy approval, attempt 1').focus()
        await page.keyboard.press('c')
        await expectStill('compare')
      })
    })

  test('Remember the settings and the panes', async ({ page }) => {
    await page.goto(`${home}#refund`)
    const left = page.getByRole('complementary', { name: 'Tests' })
    const before = (await left.boundingBox())?.width ?? 0
    await page.getByRole('separator', { name: 'Resize tests' }).press('ArrowRight')
    await page.getByRole('button', { name: 'Hide details' }).click()
    await page.getByRole('button', { name: 'View' }).click()
    const menu = page.getByRole('dialog', { name: 'View' })
    await menu.getByRole('group', { name: 'Theme' }).getByText('Dark').click()
    await menu.getByRole('group', { name: 'Density' }).getByText('Compact').click()
    await page.reload()
    expect((await left.boundingBox())?.width).toBe(before + 24)
    await expect(detail(page)).toBeHidden()
    await expect(page.locator('html')).toHaveCSS('color-scheme', 'dark')
    expect((await map(page).locator('li').first().boundingBox())?.height).toBe(30)
    await page.getByRole('button', { name: 'View' }).click()
    await menu.getByRole('button', { name: 'Reset to defaults' }).click()
    await expect(detail(page)).toBeVisible()
    expect((await left.boundingBox())?.width).toBe(before)
  })

  test('Fit a phone, from the first screen to a result and back', async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 })
    const width = () => page.evaluate(() => document.documentElement.scrollWidth)
    await page.goto(home)
    expect(await width()).toBe(390)
    await page.getByRole('button', { name: 'Search' }).click()
    await page.getByRole('combobox').fill('greet a person')
    await page.getByRole('option').filter({ hasText: 'Case in 01-hello' }).click()
    await openPane(page, 'Details')
    await expect(detail(page).locator('.chip')).toHaveText('Passed')
    await expect(detail(page).getByRole('status')).toHaveText('Hello, Ada!')
    await expect(map(page)).toBeHidden()
    expect(await width()).toBe(390)
    await page.goBack()
    await expect(summary(page)).toBeVisible()
    // The widest map, with its labels, still fits.
    await page.goto(`${home}#fulfillment/route/40`)
    await openPane(page, 'Map')
    await expect(map(page).getByRole('button', { name: /^Wait shipment/ })).toBeAttached()
    for (const pane of ['Tests', 'Map', 'Details']) {
      await openPane(page, pane)
      expect(await width()).toBe(390)
    }
    await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText('Route 40 of 216')
  })
}
