import { describe, expect, it } from 'vitest'
import { z } from 'zod'
import { inspect, type Manifest, toSVG } from '../../src/inspect'
import { defineWizard } from '../../src/wizard/define-wizard'

const review = inspect(
  defineWizard(
    {
      name: 'review',
      description: 'Asks a person before it publishes.',
      context: z.object({}),
      events: { decided: z.object({}) },
    },
    ({ step, steps }) => {
      const ask = step({
        description: 'Waits for an editor.',
        waitFor: { decided: () => ({ done: true }) },
        targets: ['publish', 'discard'],
        next: () => 'publish' as const,
      })
      return steps({
        ask,
        publish: step({ run: () => 1, retry: { retries: 1 } }),
        discard: step({ run: () => 2 }),
      })
    },
  ),
)

const texts = (svg: string) => [...svg.matchAll(/<text[^>]*>([^<]*)<\/text>/g)].map((m) => m[1])

/** One step with the given header, so a test can vary the text alone. */
const single = (header: Partial<Manifest>, step: Partial<Manifest['nodes'][number]> = {}) => ({
  ...review,
  edges: [],
  ...header,
  nodes: [{ id: 'only', path: [], kind: 'step' as const, hooks: [], ...step }],
})

describe('toSVG', () => {
  it('puts the name, the purpose and a labelled stop for every step in one file', () => {
    const svg = toSVG(review)
    expect(svg).toMatch(/^<svg xmlns="http:\/\/www\.w3\.org\/2000\/svg" /)
    expect(svg).toContain('<title>review</title>')
    expect(texts(svg)).toEqual([
      'review',
      'Asks a person before it publishes.',
      'Ask',
      'Waits for decided',
      'Waits for an editor.',
      'Publish',
      'Retries once',
      'Discard',
    ])
    expect(svg.match(/<circle/g)).toHaveLength(3)
    // Only a step that can end the run has a filled stop.
    expect(svg.match(/<circle class="stop end"/g)).toHaveLength(2)
    // Both ways out of the wait depend on the hook, so nothing is drawn as certain.
    expect(svg).toContain('<path class="line maybe"')
    expect(svg).not.toContain('<path class="line"')
    expect(toSVG(JSON.parse(JSON.stringify(review)))).toBe(svg)
  })

  it('escapes markup and drops characters that no XML file may contain', () => {
    const svg = toSVG(
      single(
        { name: 'a < b & "c"', description: '</text><script>alert(1)</script>' },
        { id: 'x', label: 'bell\u0007 \ud800 & 🚀', description: '<b>' },
      ),
    )
    expect(svg).not.toMatch(/<script|<b>/)
    expect(svg).not.toContain('\u0007')
    expect(svg).not.toContain('\ud800')
    expect(svg).toContain('<title>a &#60; b &#38; &#34;c&#34;</title>')
    expect(texts(svg)).toContain('bell  &#38; 🚀')
  })

  it('wraps long text and shortens what does not fit', () => {
    const svg = toSVG(
      single({ description: 'word '.repeat(200) }, { description: 'x '.repeat(400) }),
    )
    const lines = texts(svg)
    expect(lines.filter((line) => line?.startsWith('word'))).toHaveLength(3)
    expect(lines.filter((line) => line?.startsWith('x'))).toHaveLength(1)
    expect(lines.filter((line) => line?.endsWith('…'))).toHaveLength(2)
  })

  it('shrinks a long name to the width of the picture', () => {
    const size = (name: string) =>
      Number(/font-size="(\d+)" font-weight="600"/.exec(toSVG(single({ name })))?.[1])
    expect(size('refund')).toBe(18)
    expect(size('n'.repeat(90)) * 0.6 * 90).toBeLessThanOrEqual(744)
  })

  it('moves notes below a title they would run into', () => {
    const waitsFor = ['warehouse.shipment.confirmed.by.the.carrier.after.pickup']
    const label = 'Wait until the carrier has confirmed that it has the parcel'
    const svg = toSVG(single({}, { label, waitsFor, description: 'Then ship.' }))
    expect(texts(svg)).toContain(`Waits for ${waitsFor[0]}. Then ship.`)
    expect(svg).not.toContain('text-anchor="end"')
  })
})
