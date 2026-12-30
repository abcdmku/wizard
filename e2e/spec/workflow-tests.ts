/** What a reader can do on the page of one workflow. */
import { expect, test } from '@playwright/test'
import { breakCase, caseOf, caseRow, detail, home, map, notesOf, readMap } from './support'

export function testWorkflow() {
  test('Draw the path that a case really took, with the values of each step', async ({ page }) => {
    await page.goto(`${home}#refund`)
    await caseRow(page, 'Request 900, manager approval, attempt 2').click()
    await expect(detail(page).locator('.chip')).toHaveText('Passed')
    expect(await notesOf(page)).toEqual([
      'Submitted',
      'Done',
      'Went to Manager approval',
      'Received refund.approved',
      'Skipped',
      'Done on attempt 2',
    ])
    const { lit } = await readMap(page)
    expect(lit).toContain('["route"] ["managerApproval"]')
    expect(lit).not.toContain('["route"] ["policyApproval"]')

    await detail(page).getByRole('button', { name: 'Sent' }).click()
    await expect(detail(page)).toContainText('Event refund.approved at +0ms')
    await expect(detail(page)).toContainText('"amount": 900')

    await map(page).getByRole('button', { name: /^Pay/ }).click()
    const step = page.getByRole('article', { name: 'Step' })
    await expect(step).toContainText('needs.order')
    await expect(step).toContainText('"total": 250')
    await expect(step.locator('.detail-section', { hasText: 'Returned' })).toContainText('refundId')
    await expect(detail(page)).toContainText('e2e/fixtures/orders.cases.ts')
  })

  test('Say what a step does when no case is open', async ({ page }) => {
    await page.goto(`${home}#refund`)
    await map(page)
      .getByRole('button', { name: /^Manager approval/ })
      .click()
    const step = page.getByRole('article', { name: 'Step' })
    await expect(step).toContainText('Waits for a manager to approve the refund.')
    await expect(step).toContainText('No case has run yet. 1 of 2 routes goes through it.')
    await step.getByRole('button', { name: 'Pay' }).click()
    await expect(step.getByRole('heading', { name: 'Pay' })).toBeVisible()
  })

  test('Replay a case with the keys and the scrubber', async ({ page }) => {
    await page.goto(`${home}#refund/run/10`)
    const moment = page.getByRole('slider', { name: 'Moment' })
    await expect(moment).toHaveValue('26')
    await detail(page).getByRole('button', { name: 'Log' }).click()
    await detail(page).getByRole('button', { name: 'managerApproval entered' }).click()
    const approval = map(page).getByRole('button', { name: /^Manager approval/ })
    await expect(approval).toContainText('Waiting for refund.approved')
    await expect(map(page).getByRole('button', { name: /^Pay/ })).not.toContainText('Running')
    await page.keyboard.press('.')
    await page.keyboard.press('.')
    await expect(approval).toContainText('Received refund.approved')
    await page.keyboard.press(',')
    await page.keyboard.press(',')
    await expect(approval).toContainText('Waiting for refund.approved')
    await moment.fill('0')
    expect((await readMap(page)).steps.every((step) => step.state === 'idle')).toBe(true)
    await expect(page.getByRole('button', { name: 'Step back' })).toBeDisabled()
  })

  test.describe('With motion', () => {
    test.use({ contextOptions: { reducedMotion: 'no-preference' } })
    test('Play a case at the chosen speed, and pause it', async ({ page }) => {
      await page.goto(`${home}#02-sync-invoice/run/3`)
      await expect(detail(page).locator('.chip')).toHaveText('Passed')
      const seen = page.evaluate(
        (moments) =>
          new Promise((resolve) => {
            const left = [...moments]
            const look = () => {
              if (left[0] && document.body.innerText.includes(left[0])) left.shift()
              if (left.length) requestAnimationFrame(look)
              else resolve(true)
            }
            look()
          }),
        ['Attempt 1 failed', 'Attempt 2 failed', 'Done on attempt 3'],
      )
      await page.getByRole('combobox', { name: 'Replay speed' }).selectOption('4x')
      const pause = page.getByRole('button', { name: 'Pause' })
      if (await pause.isVisible()) await pause.click()
      await page.getByRole('slider', { name: 'Moment' }).fill('0')
      await page.keyboard.press('p')
      expect(await seen).toBe(true)
      await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
      await page.keyboard.press('p')
      await page.keyboard.press('p')
      await expect(page.getByRole('button', { name: 'Play', exact: true })).toBeVisible()
    })
  })

  test('Narrow 216 routes by their outcomes and their last step', async ({ page }) => {
    await page.goto(`${home}#fulfillment?list=routes`)
    const remaining = page.locator('.remaining')
    await expect(remaining).toHaveText('216 of 216 routes')
    const outcome = (step: string) => page.getByRole('combobox', { name: `Outcome at ${step}` })
    await outcome('Wait payment authorization').selectOption(
      'Receives payment.authorization.failed',
    )
    await expect(remaining).toHaveText('72 of 216 routes')
    await outcome('Wait shipment').selectOption('Receives shipping.shipment.succeeded')
    await page.getByRole('combobox', { name: 'Last step' }).selectOption('Ends at Complete')
    await expect(remaining).toHaveText('9 of 216 routes')
    await expect(page.getByRole('group', { name: 'Routes' }).locator('.list-row')).toHaveCount(9)
    // Steps that none of the nine can reach are not lit.
    const { steps } = await readMap(page)
    expect(steps.find((step) => step.step === '["markPaymentAuthorizationTimeout"]')?.state).toBe(
      'idle',
    )
    await page.reload()
    await expect(remaining).toHaveText('9 of 216 routes')
    await page.getByRole('button', { name: 'Clear' }).click()
    await expect(remaining).toHaveText('216 of 216 routes')
  })

  test('Compare two cases on one map', async ({ page }) => {
    await page.goto(`${home}#refund/run/10`)
    const first = caseRow(page, 'Request 99, policy approval, attempt 1')
    await first.hover()
    await page
      .getByRole('button', { name: 'Compare with Request 99, policy approval, attempt 1' })
      .click()
    await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText('4 steps differ')
    const route = map(page).getByRole('button', { name: /^Route/ })
    await expect(route).toContainText('Went to Manager approval')
    await expect(route).toContainText('Went to Policy approval')
    const differences = page.getByRole('list', { name: 'Differences' })
    await expect(differences.getByRole('button', { name: /^Request/ })).toContainText(
      'Returns another value',
    )
    expect(new URL(page.url()).hash).toBe('#refund/run/10?with=run/1')
    await detail(page).getByRole('button', { name: 'Swap' }).click()
    expect(new URL(page.url()).hash).toBe('#refund/run/1?with=run/10')
    await page.reload()
    await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText('4 steps differ')
    await page.keyboard.press('Escape')
    await expect(detail(page).getByRole('heading', { level: 2 })).toHaveText(
      'Request 99, policy approval, attempt 1',
    )
  })

  test('Repeat a case until it fails, and call it flaky', async ({ page }) => {
    const item = caseOf('01-hello', 'Greet a person by name')
    await breakCase(page, item, 'Sometimes wrong', 7)
    await page.goto(`${home}#01-hello/run/1`)
    await expect(detail(page).locator('.chip')).toHaveText('Passed')
    await detail(page).getByRole('button', { name: 'Repeat 25 times' }).click()
    await expect(detail(page).locator('.chip')).toHaveText('Flaky')
    await expect(detail(page).getByRole('status')).toHaveText(
      'Flaky. It passed 6 times, then failed: Sometimes wrong',
    )
  })

  test('Fade what is off the path of a step, and what a search does not match', async ({
    page,
  }) => {
    await page.goto(`${home}#refund`)
    const faded = async () =>
      (await readMap(page)).steps.filter((step) => step.isFaded).map((step) => step.step)
    await map(page)
      .getByRole('button', { name: /^Manager approval/ })
      .click()
    expect(await faded()).toEqual(['["order"]', '["policyApproval"]'])
    await page.getByRole('button', { name: 'View' }).click()
    await page.getByRole('switch', { name: 'Focus the path of a step' }).uncheck()
    await page.keyboard.press('Escape')
    expect(await faded()).toEqual([])
    await page.keyboard.press('/')
    await page.keyboard.type('refund.approved')
    await expect(map(page).getByRole('status')).toHaveText('1 found')
    expect(await faded()).toHaveLength(5)
    await page.keyboard.press('Escape')
    expect(await faded()).toEqual([])
    await page.keyboard.press('/')
    await page.keyboard.type('money')
    await page.keyboard.press('Enter')
    await expect(page.getByRole('article', { name: 'Step' })).toContainText('Returns the money.')
  })

  test('Walk the map and fold a child with the keyboard', async ({ page }) => {
    await page.goto(`${home}#09-checkout/run/1`)
    await expect(detail(page).locator('.chip')).toHaveText('Passed')
    await map(page)
      .getByRole('button', { name: /^Shipping/ })
      .focus()
    for (let i = 0; i < 6; i++) await page.keyboard.press('ArrowDown')
    const child = map(page).getByRole('button', { name: /^Fulfil/ })
    await expect(child).toBeFocused()
    await page.keyboard.press('ArrowLeft')
    await expect(map(page).locator('li')).toHaveCount(9)
    await expect(child).toBeFocused()
    await expect(child).toContainText('Done, 2 steps inside')
    expect(new URL(page.url()).hash).toContain('fold=fulfil')
    await page.keyboard.press('ArrowRight')
    await expect(map(page).locator('li')).toHaveCount(11)
    await page.keyboard.press('Enter')
    await expect(page.getByRole('article', { name: 'Step' })).toContainText('Fulfil')
  })
}
