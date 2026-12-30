import { expect, test } from '@playwright/test'
import { testFlow } from './spec/flow-tests'
import { testLayout } from './spec/layout-tests'
import { testOverview } from './spec/overview-tests'
import { catalog } from './spec/support'
import { testWorkflow } from './spec/workflow-tests'

// A replay takes a few seconds. Show the end of it at once, except where the replay is the test.
test.use({ contextOptions: { reducedMotion: 'reduce' } })

const errors: Error[] = []
test.beforeEach(({ page }) => {
  errors.length = 0
  page.on('pageerror', (error) => errors.push(error))
})
test.afterEach(() => expect(errors).toEqual([]))

for (const flow of catalog) test.describe(`@${flow.slug} `, () => testFlow(flow))
test.describe('Overview', testOverview)
test.describe('Workflow', testWorkflow)
test.describe('Layout', testLayout)
