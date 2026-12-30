import { inspect, toMarkdown } from '@openwizard/core/inspect'
import { expect, it } from 'vitest'
import { approval } from './wait'

it('keeps the approval diagram and step table current', async () => {
  const page = toMarkdown(inspect(approval))
  await expect(page).toMatchFileSnapshot('./approval.md')
})
