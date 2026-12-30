import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, type Page, test } from '@playwright/test'

// Test the static artifact with or without the GitHub Pages subpath, without a dev server.
const root = 'packages/docs/dist/client'
const home = readFileSync(join(root, 'index.html'), 'utf8')
const base = home.match(/href="([^"]*\/)brand\/favicon\.svg"/)?.[1] ?? '/'
test.use({
  baseURL: `http://localhost${base}`,
  viewport: { width: 320, height: 740 },
  hasTouch: true,
  isMobile: true,
})
test.beforeEach(async ({ page }) => {
  await page.route('http://localhost/**', async (route) => {
    const path = new URL(route.request().url()).pathname.slice(base.length)
    const file = join(root, path.endsWith('/') || !path ? `${path}index.html` : path)
    if (existsSync(file)) await route.fulfill({ path: file })
    else await route.fulfill({ status: 404 })
  })
})

test('the homepage links directly to the refund diagram it describes', async ({ page }) => {
  await page.goto('./')
  const headline = await page.getByRole('heading', { level: 1 }).innerText()
  await expect(page.locator('meta[property="og:image:alt"]')).toHaveAttribute('content', headline)
  const descriptions = page.locator('.review .flow-about')
  await expect(descriptions.first()).toBeVisible()
  for (const description of await descriptions.all()) {
    expect(
      await description.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1,
      ),
    ).toBe(true)
  }
  await page.getByRole('link', { name: 'Explore the refund flow' }).tap()
  await expect(page).toHaveURL(/flows\/refund\/?$/)
  await expect(page.getByRole('heading', { level: 1 })).toHaveText('refund')
  await expect(page.locator('.flow-split .flow-map')).toBeVisible()
})

test('refund tests compare limits, run the selected attempt and verify all three requests', async ({
  page,
}) => {
  const modules: string[] = []
  page.on('request', (request) => {
    if (request.url().includes('.cases-')) modules.push(request.url())
  })
  await page.goto('flows/refund/')
  for (const text of await page.locator('.flow-split .flow-about').all()) {
    expect(
      await text.evaluate(
        (el) => el.scrollWidth <= el.clientWidth && el.scrollHeight <= el.clientHeight + 1,
      ),
    ).toBe(true)
  }
  const overview = page.getByRole('complementary', { name: 'Overview' })
  expect(
    await overview.locator(':scope > div').evaluate((el) => el.scrollHeight <= el.clientHeight),
  ).toBe(true)
  const tests = page.getByRole('region', { name: '12 test cases' })
  await page.getByRole('link', { name: '12 tests' }).tap()
  await expect(page).toHaveURL(/#tests$/)
  await expect(tests.getByRole('button', { name: 'Run all' })).toBeInViewport()
  await expect(tests.getByRole('button', { name: /\$99.*Automatic/ })).toBeVisible()
  await tests.getByRole('button', { name: /\$100.*Manager/ }).tap()
  await expect(tests.getByRole('button', { name: /\$100.*Manager/ })).toHaveAttribute(
    'aria-pressed',
    'true',
  )
  await tests.getByRole('button', { name: /\$900.*Manager.*\$250/ }).tap()
  await expect(tests).toContainText('$250 order total')
  await expect(tests).toContainText('Expected for $900')
  expect(modules).toHaveLength(0)
  await tests.getByRole('button', { name: /Run Request 900, manager approval, attempt 2/ }).tap()
  await expect(tests).toContainText('Refunded $250 with manager approval')
  await tests
    .getByRole('button', { name: /Run Request 900, manager approval, retries exhausted/ })
    .tap()
  await expect(tests).toContainText('Refund halted after 3 attempts')
  await expect(tests).toContainText('2 passed')
  await tests.getByRole('button', { name: 'Run all' }).tap()
  await expect(tests).toContainText('12 passed')
  await tests.getByRole('button', { name: /\$99.*Automatic/ }).tap()
  await expect(tests.getByRole('button', { name: /Passed.*Request 99/ })).toHaveCount(4)
  expect(modules).toHaveLength(1)
  expect(await tests.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
})

for (const entry of readdirSync(join(root, 'flows'), { withFileTypes: true })) {
  if (!entry.isDirectory()) continue
  test(`${entry.name} exposes every case through its input comparison`, async ({ page }) => {
    await page.goto(`flows/${entry.name}/#tests`)
    const panel = page.locator('#tests')
    const count = Number.parseInt(await panel.getByRole('heading').innerText(), 10)
    const choices = panel.locator('.case-inputs button')
    await expect(choices.first()).toBeVisible()
    const seen = new Set<string>()
    for (const choice of await choices.all()) {
      await choice.tap()
      await expect(choice).toHaveAttribute('aria-pressed', 'true')
      const rows = panel.locator('.case-item button')
      await expect(rows.first()).toBeVisible()
      const scenarios = await rows.locator('.case-when').allTextContents()
      expect(new Set(scenarios).size).toBe(scenarios.length)
      for (const title of await rows.evaluateAll((items) => items.map((item) => item.ariaLabel))) {
        expect(title).toBeTruthy()
        seen.add(title ?? '')
      }
      expect(await panel.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
    }
    expect(seen.size).toBe(count)
    await panel
      .getByRole('button', { name: count === 1 ? 'Run test' : 'Run all', exact: true })
      .tap()
    await expect(panel.getByRole('status')).toHaveText(`${count} passed`)
  })
}

test('a missing suite never counts as a passing case', async ({ page }) => {
  await page.route('**/assets/basics.cases-*.js', (route) => route.abort())
  await page.goto('flows/01-hello/#tests')
  const tests = page.getByRole('region', { name: '1 test case' })
  await tests.getByRole('button', { name: 'Run test', exact: true }).tap()
  await expect(tests.getByRole('status')).toContainText('1 failed')
  await expect(tests).toContainText('Reload the page')
})

async function pauseScripts(page: Page) {
  let release!: () => void
  const paused = new Promise<void>((resolve) => {
    release = resolve
  })
  await page.route('**/assets/*.js', async (route) => {
    await paused
    await route.fallback()
  })
  return release
}

test('large suites accept a filter as soon as the controls are ready', async ({ page }) => {
  const release = await pauseScripts(page)
  await page.goto('flows/11-order-workflow/', { waitUntil: 'commit' })
  const tests = page.getByRole('region', { name: '17 test cases' })
  await expect(tests.getByRole('searchbox')).toBeDisabled()
  await expect(tests.getByRole('button', { name: 'Run all' })).toBeDisabled()
  release()
  await tests.getByRole('searchbox').fill('4 payment outages')
  await expect(tests.getByRole('button', { name: 'Run 1', exact: true })).toBeEnabled()
  await tests.getByRole('button', { name: /Run 4 payment outages/ }).tap()
  await expect(tests).toContainText('Order failed. Performed release r1')
  await expect(tests).toContainText('1 passed')
})

test('all four tabs fit and the map leaves the demo controls tappable', async ({ page }) => {
  await page.goto('./')
  await expect(page.getByRole('heading', { name: 'Failures you can rely on' })).toBeVisible()
  const tabs = page.getByRole('tablist')
  expect(await tabs.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  await tabs.getByRole('tab', { name: 'Time out' }).tap()
  const demo = page.getByRole('tabpanel')
  await demo.getByRole('button', { name: 'Run', exact: true }).tap()
  await expect(demo.getByRole('button', { name: /Skip/ })).toBeVisible()
  for (const item of await demo.locator('.run-actions button, .flow-line > *').all()) {
    expect(await item.evaluate((el) => el.scrollWidth <= el.clientWidth)).toBe(true)
  }
  await demo.getByRole('button', { name: /Skip/ }).tap()
  await expect(demo.getByRole('button', { name: 'Run again' })).toBeVisible()
})

test('the checkout timeline stays put while controls change', async ({ page }) => {
  await page.goto('./')
  const order = page.getByRole('region', { name: 'A live order' })
  await expect(order.getByRole('button', { name: 'Stop process' })).toBeVisible()
  const top = () =>
    order.locator('.timeline').evaluate((e) => e.getBoundingClientRect().y + scrollY)
  const before = await top()
  await expect(order.getByRole('button', { name: /Skip/ })).toBeVisible({ timeout: 12000 })
  expect(await top()).toBeCloseTo(before, 0)
  await order.getByRole('button', { name: /Skip/ }).tap()
  await expect(order.locator('.run-window-caption')).toContainText('refunded')
  expect(await top()).toBeCloseTo(before, 0)
})

test('search and the phone menu have touch exits and close on resize', async ({ page }) => {
  await page.goto('getting-started/')
  await page.getByRole('button', { name: 'Search documentation' }).tap()
  await page.getByRole('button', { name: 'Close search' }).tap()
  await page.getByRole('button', { name: 'Open menu' }).tap()
  await expect(page.getByRole('dialog')).toBeVisible()
  await page.setViewportSize({ width: 900, height: 400 })
  await expect(page.getByRole('dialog')).toBeHidden()
})

for (const route of ['flows/fulfillment/', 'playground/']) {
  test(`view options fit the phone on ${route}`, async ({ page }) => {
    await page.goto(route)
    await page.locator('.view-menu summary').tap()
    await expect(page.locator('.view-menu > div')).toBeInViewport({ ratio: 1 })
  })
}

test('the wide artwork continues behind the demo without a horizontal fade', async ({ page }) => {
  await page.setViewportSize({ width: 2500, height: 1290 })
  await page.goto('./')
  const backdrop = page.locator('.hero-backdrop')
  await expect(backdrop).toHaveCSS('mask-image', 'none')
  const bounds = await backdrop.evaluate((el) => el.getBoundingClientRect().bottom)
  const demo = await page.locator('.run-window .frame').evaluate((el) => el.getBoundingClientRect())
  expect(bounds).toBeGreaterThan(demo.top + demo.height / 2)
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBe(2500)
})

test('the background moves slower than the page and respects reduced motion', async ({ page }) => {
  // Scroll the prerendered page before the client is ready, as on a slow connection.
  const release = await pauseScripts(page)
  await page.goto('./', { waitUntil: 'commit' })
  const art = page.locator('.hero-art')
  const drift = () =>
    art.evaluate((el) => new DOMMatrixReadOnly(getComputedStyle(el).transform).m42)
  await expect(page.locator('.site-footer')).toBeAttached()
  await page.evaluate(() => window.scrollTo(0, 180))
  release()
  await expect(
    page.getByRole('region', { name: 'A live order' }).getByText('Stop process'),
  ).toBeVisible()
  expect(await page.evaluate(() => window.scrollY)).toBe(180)
  await expect.poll(drift).toBeGreaterThan(0)
  expect(await drift()).toBeLessThan(180)
  await page.emulateMedia({ reducedMotion: 'reduce' })
  await expect(art).toHaveCSS('transform', 'none')
  await page.getByRole('link', { name: 'Get started', exact: true }).first().tap()
  await expect(page).toHaveURL(/getting-started\/?$/)
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(0)
  await page.goBack()
  await expect.poll(() => page.evaluate(() => window.scrollY)).toBe(180)
})

test('playback leaves the reader at the top of a short page', async ({ page }) => {
  await page.setViewportSize({ width: 375, height: 480 })
  await page.goto('playground/')
  const replay = page.getByRole('button', { name: 'Replay' })
  await expect(replay).toBeEnabled({ timeout: 20000 })
  expect(await page.evaluate(() => window.scrollY)).toBe(0)
})
