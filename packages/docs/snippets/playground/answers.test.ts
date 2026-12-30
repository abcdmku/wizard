import { toJSONSchema } from '@openwizard/core/inspect'
import { expect, it } from 'vitest'
import { z } from 'zod'
import { sampleOf, span } from '../../src/components/playground/answers'

it('suggests a payload that the schema accepts', () => {
  const schema = z.object({
    by: z.string(),
    amount: z.number().positive(),
    approved: z.boolean(),
    warehouse: z.enum(['east', 'west']),
    trackingUrl: z.url(),
    lines: z.array(z.object({ sku: z.string() })).min(1),
    note: z.string().optional(),
  })
  const payload = sampleOf(toJSONSchema(schema, 'input'))
  expect(schema.safeParse(payload).success).toBe(true)
  expect(payload).not.toHaveProperty('note')
})

it('writes a pause the way a person says it', () => {
  expect([200, 1000, 90_000, 3_600_000, 172_800_000].map(span)).toEqual([
    '200 ms',
    '1 second',
    '2 minutes',
    '1 hour',
    '2 days',
  ])
})
