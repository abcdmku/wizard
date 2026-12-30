/**
 * Example 07's ingest pipeline (`ingest → (normalize ∥ enrich) → gate → persist → done`, with
 * `when` on the enrichment branch and an AND-join decision) plus one addition so the page has
 * an external event to send: an `approve` wait step (with a timeout) before `persist`.
 */
import { boundary, defineWizard } from '@openwizard/core'
import { z } from 'zod'

export interface Deps {
  source: { fetch(name: string): { rows: number } }
  normalizer: { run(rows: number): Promise<{ normalized: number }> }
  enricher: { run(rows: number): Promise<{ enriched: number; quality: number }> }
  warehouse: { write(batch: { normalized: number; enriched: number }): { batchId: string } }
}

export const pipeline = defineWizard(
  {
    name: 'ingest-pipeline',
    description:
      'Stores a batch after review. Low scores and missed approval deadlines send the batch to quarantine.',
    version: 2,
    context: z.object({
      source: z.string(),
      enrichment: z.enum(['on', 'off']).default('on'),
    }),
    events: { 'review.approved': z.object({ by: z.string().min(1) }) },
    deps: boundary.trusted<Deps>(),
    concurrency: 2,
  },
  ({ step, steps }) => {
    const ingest = step({
      description: 'Fetches the source and reports how many rows it holds.',
      run: ({ context, deps }) => deps.source.fetch(context.source),
      retry: { retries: 2, backoff: 800 },
    })
    const normalize = step({
      description: 'Runs the normalizer and returns the number of rows it processed.',
      needs: { ingest },
      run: ({ needs, deps }) => deps.normalizer.run(needs.ingest.rows),
    })
    const enrich = step({
      description: 'When enrichment is on, returns the enriched row count and a quality score.',
      needs: { ingest },
      run: ({ needs, deps }) => deps.enricher.run(needs.ingest.rows),
      when: ({ context }) => context.enrichment === 'on',
      retry: { retries: 1, backoff: 1_200 }, // the fake enricher fails its first call
    })
    const gate = step({
      description: 'Quarantines scores below 0.8. Batches with enrichment off still need approval.',
      // The optional need lets the gate run when enrichment is switched off and skipped.
      needs: { normalize, enrich: { optional: enrich } },
      targets: ['approve', 'quarantine'],
      next: ({ context, needs }) =>
        context.enrichment === 'off' || (needs.enrich?.quality ?? 0) >= 0.8
          ? 'approve'
          : 'quarantine',
    })
    const approve = step({
      description: 'Waits up to two minutes for a reviewer to approve the batch.',
      waitFor: { 'review.approved': ({ payload }) => ({ done: payload }) },
      timeout: { after: '2m', next: 'quarantine' },
    })
    // A timed-out approval is skipped, so persist and done, which need it, are skipped too.
    const persist = step({
      description: 'Writes both row counts to the warehouse, using zero for skipped enrichment.',
      needs: { approve, normalize, enrich: { optional: enrich } },
      run: ({ needs, deps }) =>
        deps.warehouse.write({
          normalized: needs.normalize.normalized,
          enriched: needs.enrich?.enriched ?? 0,
        }),
    })
    const quarantine = step({
      description: 'Skips storage and reports the quality score, or zero if enrichment was off.',
      needs: { enrich: { optional: enrich } },
      run: ({ needs }) => `quarantined (quality ${needs.enrich?.quality ?? 0})`,
    })
    const done = step({
      description: 'Returns the original row count and the name of the reviewer who approved it.',
      needs: { ingest, approve, persist },
      run: ({ needs }) => `stored ${needs.ingest.rows} rows, approved by ${needs.approve.by}`,
    })
    return steps(
      { ingest, normalize, enrich, gate, approve, persist, quarantine, done },
      { start: 'ingest' },
    )
  },
)

/** Switches the page flips to break a service on purpose. */
export interface Faults {
  isEnrichmentDown: boolean
}

/** Fake services that take real time. The enricher fails its first call, and every call while down. */
export function makeDeps(delayMs = 900, faults: Faults = { isEnrichmentDown: false }): Deps {
  let enrichCalls = 0
  const after = <T>(value: T): Promise<T> =>
    new Promise((resolve) => setTimeout(() => resolve(value), delayMs))
  return {
    source: { fetch: () => ({ rows: 100 }) },
    normalizer: { run: (rows) => after({ normalized: rows }) },
    enricher: {
      run: async (rows) => {
        await after(undefined)
        enrichCalls += 1
        if (faults.isEnrichmentDown) throw new Error('enrichment service unavailable')
        if (enrichCalls === 1) throw new Error('enrichment service is warming up')
        return after({ enriched: rows, quality: 0.9 })
      },
    },
    warehouse: { write: () => ({ batchId: 'b-1' }) },
  }
}
