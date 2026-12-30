import { createTestScheduler } from '@openwizard/core/testing'
import { batch } from '../../examples/07-dag-pipeline/src/batch'
import { type Deps, pipeline } from '../../examples/07-dag-pipeline/src/pipeline'
import { pipeline as review } from '../../examples/10-devtools/src/pipeline'
import {
  deploymentProbe,
  runDeploymentProbe,
} from '../../examples/13-deployment-artifacts/src/deployment-probe'
import { check } from '../check'
import type { RuntimeCase } from '../types'

const cases: RuntimeCase[] = []
const settle = () => new Promise<void>((resolve) => setTimeout(resolve, 0))

for (const count of [0, 1, 5]) {
  cases.push({
    wizard: batch,
    title: `Convert ${count} ${count === 1 ? 'item' : 'items'}, preserve order and sum`,
    example: {
      inputs: {
        Batch: `${count} ${count === 1 ? 'item' : 'items'}`,
        Parallel: String(Math.min(count, 2)),
        Restart: 'No',
      },
      note: 'Each item doubles in value. Up to two conversions can run together, and results keep their input order.',
      when: count ? 'Converted' : 'Empty batch',
      outcome: `Total of ${count * (count + 1)}`,
    },
    async run() {
      const items = Array.from({ length: count }, (_, n) => ({ id: String(n), value: n + 1 }))
      let concurrent = 0
      let peak = 0
      const run = batch.create(
        { items },
        {
          deps: {
            async convert({ value }) {
              peak = Math.max(peak, ++concurrent)
              await Promise.resolve()
              concurrent--
              return value * 2
            },
          },
        },
      )
      try {
        check((await run.start()).ok, 'Could not start batch')
        const result = await run.awaitOutcome()
        check(result.status === 'done' && result.output === count * (count + 1), 'Incorrect total')
        const converted = run.getState().steps.converted.output
        check(
          converted?.join() === items.map((item) => item.value * 2).join(),
          'Item order changed',
        )
        check(peak === Math.min(count, 2), 'Expected at most two concurrent conversions')
        return `Total ${result.output} across ${count} items`
      } finally {
        run.dispose()
      }
    },
  })
}

cases.push({
  wizard: batch,
  title: 'Restart after partial failure, retry just the failed item',
  example: {
    inputs: { Batch: '2 items', Parallel: '2', Restart: 'Yes' },
    note: 'Item B finishes before A fails. The saved result survives the restart.',
    when: 'Retry A',
    outcome: 'Total of 14 · B kept',
  },
  async run() {
    const items = [
      { id: 'a', value: 2 },
      { id: 'b', value: 5 },
    ]
    const calls: string[] = []
    let offline = true
    const deps = {
      async convert({ id, value }: (typeof items)[number]) {
        calls.push(id)
        if (id === 'a' && offline) {
          await settle() // b completes first and must survive the restart.
          throw new Error('Converter offline')
        }
        return value * 2
      },
    }
    let run = batch.create({ items }, { deps })
    try {
      check((await run.start()).ok, 'Could not start batch')
      const outcome = await run.awaitOutcome()
      check(outcome.status === 'halted', 'Expected a recoverable failure')
      run.dispose()
      offline = false
      run = batch.resume(outcome.snapshot, { deps })
      check((await run.retry('converted')).ok, 'Could not retry failed item')
      const result = await run.awaitOutcome()
      check(result.status === 'done' && result.output === 14, 'Lost work on restart')
      check(calls.join() === 'a,b,a', 'Retried a completed item')
      return `Total ${result.output} after converting ${calls.join(', ')}`
    } finally {
      run.dispose()
    }
  },
})

// Cross each reachable gate with all successful retry counts. A failed task ends its branch
// before downstream choices matter, so test that prefix just once.
function* pipelineInputs() {
  for (const score of [undefined, 0.79, 0.8]) {
    yield { score, action: 'automatic', fetchFailures: 0, enrichFailures: 0 }
    const actions = score === undefined || score >= 0.8 ? ['approve', 'expire'] : ['quarantine']
    for (const fetchFailures of [0, 1, 2]) {
      for (const enrichFailures of score === undefined ? [0] : [0, 1]) {
        for (const action of actions) yield { score, action, fetchFailures, enrichFailures }
      }
    }
  }
  for (const fetchFailures of [0, 1, 2]) {
    yield { score: 0.8, action: 'halt enrichment', fetchFailures, enrichFailures: 2 }
  }
  yield { score: 0.8, action: 'halt source', fetchFailures: 3, enrichFailures: 0 }
}

for (const { score, action, fetchFailures, enrichFailures } of pipelineInputs()) {
  const automatic = action === 'automatic'
  const quality = score === undefined ? 'no enrichment' : `quality ${score}`
  const attempt = Math.min(3, fetchFailures + 1)
  const stages = [`Source attempt ${attempt}`]
  if (score !== undefined && fetchFailures < 3) {
    stages.push(`enrich attempt ${Math.min(2, enrichFailures + 1)}`)
  }
  if (!action.startsWith('halt')) stages.push(quality)
  stages.push(action)
  const gate = score === undefined || score >= 0.8
  const stored = action === 'approve' || (automatic && gate)
  const stopped = action.startsWith('halt')
  const enrichment =
    score === undefined || fetchFailures === 3
      ? 'Off'
      : enrichFailures === 0
        ? 'First try'
        : enrichFailures === 1
          ? 'Retry'
          : 'Halted'
  const reviewResult =
    action === 'approve' ? ' · approved' : action === 'expire' ? ' · timeout' : ''
  cases.push({
    wizard: automatic ? pipeline : review,
    title: stages.join(', '),
    example: {
      inputs: {
        Quality: stopped ? 'No score' : score === undefined ? 'Off' : score.toFixed(2),
        Enrichment: enrichment,
        Gate: stopped ? 'Stopped' : !gate ? 'Hold' : automatic ? 'Auto' : 'Review',
      },
      note: stopped
        ? 'Exhausting retries stops the pipeline before any warehouse write.'
        : !gate
          ? 'Quality below 0.80 sends all seven rows to quarantine.'
          : automatic
            ? 'A score of at least 0.80 or disabled enrichment allows the warehouse write.'
            : 'A reviewer has two minutes to approve the write. Unapproved rows go to quarantine.',
      when: automatic ? '7 rows' : `Fetch ${attempt}${reviewResult}`,
      outcome: stopped
        ? action === 'halt source'
          ? 'Source halted'
          : 'Enrichment halted'
        : stored
          ? '7 rows stored'
          : '7 rows quarantined',
    },
    async run() {
      const scheduler = createTestScheduler()
      const writes: string[] = []
      let fetches = 0
      let enrichments = 0
      const deps: Deps = {
        source: {
          fetch() {
            if (++fetches <= fetchFailures) throw new Error('Offline')
            return { rows: 7 }
          },
        },
        normalizer: { run: async (rows) => ({ normalized: rows }) },
        enricher: {
          async run(rows) {
            if (++enrichments <= enrichFailures) throw new Error('Offline')
            return { enriched: rows, quality: score ?? 0 }
          },
        },
        warehouse: {
          write({ normalized, enriched }) {
            writes.push(`${normalized}:${enriched}`)
            return { batchId: 'batch-1' }
          },
        },
      }
      const context = { source: 'orders', enrichment: score === undefined ? 'off' : 'on' } as const
      const reviewed = automatic ? undefined : review.create(context, { scheduler, deps })
      const run = reviewed ?? pipeline.create(context, { scheduler, deps })
      try {
        check((await run.start()).ok, 'Could not start pipeline')
        for (let i = 0; i < Math.min(2, fetchFailures); i++) {
          await settle()
          check(
            run.getState().steps.ingest.retryAt === scheduler.now() + 800,
            'Wrong source retry time',
          )
          scheduler.advance(800)
        }
        if (enrichFailures) {
          await settle()
          check(
            run.getState().steps.enrich.retryAt === scheduler.now() + 1200,
            'Wrong enrichment retry time',
          )
          scheduler.advance(1200)
        }
        const outcome = await run.awaitOutcome()
        check(fetches === Math.min(3, fetchFailures + 1), 'Unexpected source attempts')
        const skipped = score === undefined || fetchFailures === 3
        check(
          enrichments === (skipped ? 0 : Math.min(2, enrichFailures + 1)),
          'Wrong enrichment attempts',
        )
        if (action.startsWith('halt')) {
          check(outcome.status === 'halted', 'Expected halted pipeline')
          check(!writes.length, 'Stored data after failure')
          return `Stopped after ${fetches} source and ${enrichments} enrichment attempts`
        }
        if (reviewed && action !== 'quarantine') {
          check(outcome.status === 'waiting', 'Expected approval wait')
          check(!writes.length, 'Stored data before approval')
          if (action === 'approve') {
            const sent = await reviewed.send('review.approved', { by: 'Lee' })
            check(sent.ok && sent.delivered.includes('approve'), 'Approval not delivered')
          } else scheduler.advance(120_000)
        }
        const result = await run.awaitOutcome()
        check(result.status === 'done', 'Expected completed pipeline')
        const expected = stored
          ? `stored 7 rows${automatic ? '' : ', approved by Lee'}`
          : `quarantined (quality ${score ?? 0})`
        check(result.output === expected, 'Wrong pipeline outcome')
        check(
          writes.join() === (stored ? `7:${score === undefined ? 0 : 7}` : ''),
          'Incorrect warehouse write',
        )
        return expected
      } finally {
        run.dispose()
      }
    },
  })
}

for (const requestId of ['demo', '']) {
  cases.push({
    wizard: deploymentProbe,
    title: requestId
      ? 'Valid request, echo request ID'
      : 'Empty request ID, reject before starting',
    example: {
      inputs: {
        ID: requestId || 'Empty',
        Validation: requestId ? 'Valid' : 'Invalid',
        Starts: requestId ? 'Yes' : 'No',
      },
      note: 'The probe checks the request ID before starting a run. A valid response echoes the same ID.',
      when: 'Submit',
      outcome: requestId ? 'Accepted · demo' : 'Request ID required',
    },
    async run() {
      const response = await runDeploymentProbe({ requestId })
      if (!requestId) {
        check(
          !response.ok && response.issues[0]?.path[0] === 'requestId',
          'Missing request ID issue',
        )
        return 'Rejected the empty request ID'
      }
      check(response.ok && response.result.status === 'done', 'Probe failed')
      const output = response.result.output
      check(output.requestId === requestId && output.status === 'accepted', 'Wrong probe response')
      return `Accepted request ${output.requestId}`
    },
  })
}

export default cases
