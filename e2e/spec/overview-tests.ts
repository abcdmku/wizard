/** The first page: run the suite, see a failure at once, and find a workflow. */
import { expect, test } from '@playwright/test'
import {
  breakCase,
  caseOf,
  catalog,
  catchCopies,
  detail,
  home,
  notesOf,
  runEverything,
  summary,
  table,
  total,
} from './support'

const broken = caseOf('refund', 'Request 99, policy approval, attempt 3')
const ERROR = 'Expected 1 refund\nReceived 2'

export function testOverview() {
  test('the home link and tab icon work in the offline explorer', async ({ page }) => {
    await page.goto(home)
    const logo = page.getByRole('link', { name: 'All workflows', exact: true }).locator('img')
    await expect(logo).toBeVisible()
    await expect(logo).not.toHaveJSProperty('naturalWidth', 0)
    await expect(page.locator('link[rel="icon"]')).toHaveAttribute('href', 'favicon.svg')
  })

  test('Run everything, then open a workflow to see what its cases reached', async ({ page }) => {
    await runEverything(page)
    await expect(summary(page).getByRole('status')).toHaveText(`All ${total} cases passed.`)
    const rows = table(page).locator('tbody tr')
    await expect(rows).toHaveCount(catalog.length)
    await expect(table(page).locator('tbody tr[data-phase="done"]')).toHaveCount(catalog.length)
    await expect(rows.filter({ hasText: 'fulfillment' })).toContainText('31 of 31')
    // Cases do not take every jump of the dungeon, and the page says so.
    const gaps = page.getByRole('region', { name: 'Not reached' })
    await expect(gaps.getByRole('link', { name: /^dungeon \d+ choices$/ })).toBeVisible()
    await rows.filter({ hasText: 'refund' }).getByRole('link').click()
    await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText('All 12 passed')
    expect(await notesOf(page)).toEqual([
      '12 cases',
      '12 cases',
      '12 cases',
      '8 cases',
      '4 cases',
      '12 cases',
    ])
  })

  test('Cases that run side by side reach the same steps as one at a time', async ({ page }) => {
    const coverage: string[][] = []
    for (const parallel of ['1', '8']) {
      await page.goto(home)
      await page.getByRole('button', { name: 'View' }).click()
      await page.getByRole('group', { name: 'Cases at once' }).getByText(parallel).click()
      await page.keyboard.press('Escape')
      await runEverything(page)
      await expect(summary(page).getByRole('status')).toHaveText(`All ${total} cases passed.`)
      coverage.push(await table(page).locator('.cell-coverage').allInnerTexts())
      await page.reload()
    }
    expect(coverage[1]).toEqual(coverage[0])
  })

  test('Name a failure on the first screen, copy it and run it again', async ({ page }) => {
    await breakCase(page, broken, ERROR)
    await catchCopies(page)
    await runEverything(page)
    const name = `refund: ${broken.title} failed`
    await expect(summary(page).getByRole('link', { name })).toBeInViewport()
    await expect(table(page).getByRole('row', { name: /^refund/ })).toContainText('1 failed')
    const failures = page.getByRole('list', { name: 'Failed cases' })
    await expect(failures).toBeInViewport()
    await expect(failures).toContainText(ERROR)

    await failures.getByRole('button', { name: 'Copy report' }).click()
    const report = await page.evaluate(() => window.copied)
    expect(report).toContain(`### refund: ${broken.title}`)
    expect(report).toContain(`\`\`\`\n${ERROR}\n\`\`\``)
    expect(report).toContain('- Case: `e2e/fixtures/orders.cases.ts`')
    expect(report).toContain('| Pay | Done on attempt 3 |')

    await summary(page).getByRole('link', { name }).click()
    await expect(detail(page).locator('.chip')).toHaveText('Failed')
    await expect(detail(page).getByRole('status')).toHaveText(ERROR, { useInnerText: true })
    await page.goBack()
    await page.evaluate(() => {
      window.isBroken = false
    })
    await page.getByRole('button', { name: 'Rerun failed' }).click()
    await expect(summary(page).getByRole('status')).toHaveText(`All ${total} cases passed.`)
    await expect(page.getByRole('button', { name: 'Rerun failed' })).toBeDisabled()
  })

  test('Stop at the first failure when the reader asks for it', async ({ page }) => {
    await breakCase(page, broken, ERROR)
    await page.goto(home)
    await page.getByRole('button', { name: 'View' }).click()
    await page.getByRole('switch', { name: 'Stop at the first failure' }).check()
    await page.keyboard.press('Escape')
    await page.getByRole('button', { name: 'Run all' }).click()
    await expect(page.getByRole('button', { name: 'Run all' })).toBeVisible()
    const idle = summary(page).locator('.fact', { hasText: 'Not run' }).locator('strong')
    expect(Number(await idle.innerText())).toBeGreaterThan(total / 2)
    await expect(summary(page).locator('.fact', { hasText: 'Failed' })).toContainText('1')
  })

  test('Sort and filter the workflows, and share the result as a link', async ({ page }) => {
    await page.goto(home)
    const names = table(page).locator('tbody a')
    await table(page).getByRole('button', { name: 'Routes' }).click()
    await expect(names.first()).toHaveText('fulfillment')
    await page.keyboard.press('/')
    await page.keyboard.type('checkout')
    await expect(names).toHaveText(['09-checkout', '05-checkout', '08-checkout-wizard'])
    expect(new URL(page.url()).hash).toBe('#?q=checkout&sort=-routes')
    await page.reload()
    await expect(names).toHaveText(['09-checkout', '05-checkout', '08-checkout-wizard'])
    const routes = table(page).getByRole('columnheader', { name: 'Routes' })
    await expect(routes).toHaveAttribute('aria-sort', 'descending')
    await page.getByRole('searchbox', { name: 'Filter workflows' }).fill('nothing like this')
    await expect(page.getByText('No workflow matches.')).toBeVisible()
  })

  test('Find and open a case with the keyboard alone', async ({ page }) => {
    await page.goto(home)
    await page.keyboard.press('Control+k')
    const search = page.getByRole('combobox', { name: 'Search workflows and cases' })
    await expect(search).toBeFocused()
    await search.fill('no such case')
    await expect(page.getByRole('dialog', { name: 'Search' })).toContainText(
      'Nothing matches “no such case”.',
    )
    await search.fill('refund 900 exhausted')
    await expect(page.getByRole('option')).toHaveText([/^Request 900, .*Case in refund$/])
    await page.keyboard.press('Enter')
    await expect(page.getByRole('dialog', { name: 'Search' })).toBeHidden()
    // Opening a case runs it, so a link always shows a result.
    await expect(detail(page).locator('.chip')).toHaveText('Passed')
    await page.keyboard.press('Control+k')
    await search.fill('step wait fraud review')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('article', { name: 'Step' })).toContainText('waitFraudReview')
  })
}
