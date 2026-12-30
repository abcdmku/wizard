import type { FlowEntry } from 'virtual:flows'
import { useHydrated } from '@tanstack/react-router'
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  CircleAlert,
  LoaderCircle,
  Play,
  Search,
  X,
} from 'lucide-react'
import { useEffect, useId, useRef, useState } from 'react'
import type { RuntimeCase } from '../../../../../e2e/types'
import { site } from '../../lib/site'

type Case = FlowEntry['cases'][number]
type Result = { passed: boolean; text: string }

// Keep the fixtures and their simulated services out of the initial page load.
const suites = import.meta.glob<RuntimeCase[]>('../../../../../e2e/fixtures/*.cases.ts', {
  import: 'default',
})

async function runCase(item: Case): Promise<Result> {
  const load = suites[`../../../../../e2e/fixtures/${item.module}`]
  const suite = await load?.().catch(() => undefined)
  const test = suite?.[item.index]
  if (test?.title !== item.title) {
    return { passed: false, text: 'Could not load this test. Reload the page and try again.' }
  }
  try {
    return { passed: true, text: await test.run() }
  } catch (error) {
    return { passed: false, text: error instanceof Error ? error.message : String(error) }
  }
}

function groupInputs(cases: readonly Case[]) {
  const groups = new Map<string, { example: Case['example']; items: Case[] }>()
  for (const item of cases) {
    const key = JSON.stringify(item.example.inputs)
    const group = groups.get(key)
    if (group) group.items.push(item)
    else groups.set(key, { example: item.example, items: [item] })
  }
  return [...groups.values()]
}

export function FlowTests({ cases, routes }: Pick<FlowEntry, 'cases' | 'routes'>) {
  const id = useId()
  const hydrated = useHydrated()
  const [choice, setChoice] = useState(0)
  const [query, setQuery] = useState('')
  const [running, setRunning] = useState<Case>()
  const [results, setResults] = useState(new Map<Case, Result>())
  const [detail, setDetail] = useState<Case>()
  const active = useRef(false)
  useEffect(
    () => () => {
      active.current = false
    },
    [],
  )

  const filter = query.trim().toLowerCase()
  const matches = filter
    ? cases.filter(({ title, example }) =>
        [
          title,
          ...Object.values(example.inputs),
          'when' in example ? example.when : '',
          example.outcome,
        ].some((value) => value.toLowerCase().includes(filter)),
      )
    : cases
  const groups = groupInputs(matches)
  const selected = groups[choice]
  const example = selected?.example
  const shown = selected?.items ?? []
  const failed = [...results.values()].filter((result) => !result.passed).length
  const first = cases[0]
  if (!first) return null

  async function run(batch: readonly Case[]) {
    if (active.current) return
    active.current = true
    const next = new Map(results)
    for (const item of batch) next.delete(item)
    setResults(new Map(next))
    setDetail(batch.length === 1 ? batch[0] : undefined)
    for (const item of batch) {
      setRunning(item)
      const result = await runCase(item)
      if (!active.current) return
      next.set(item, result)
      setResults(new Map(next))
    }
    active.current = false
    setRunning(undefined)
  }

  return (
    <section className="flow-tests" id="tests" aria-labelledby={id}>
      <header>
        <div>
          <h2 id={id}>
            {cases.length} test {cases.length === 1 ? 'case' : 'cases'}
          </h2>
          <p role="status" className="case-status">
            {results.size || running ? (
              <>
                <span className="case-pass">{results.size - failed} passed</span>
                {failed > 0 && <span className="case-error"> · {failed} failed</span>}
                {running && ' · Running…'}
              </>
            ) : (
              <>
                {routes} {routes === 1 ? 'route' : 'routes'} · Simulated services
              </>
            )}
          </p>
        </div>
        {cases.length > 8 && (
          <label className="case-search">
            <Search aria-hidden="true" />
            <input
              type="search"
              aria-label="Filter test cases"
              placeholder="Filter test cases"
              disabled={!hydrated}
              value={query}
              onChange={(event) => {
                setQuery(event.target.value)
                setChoice(0)
              }}
            />
          </label>
        )}
        <button
          type="button"
          className="button"
          onClick={() => run(matches)}
          disabled={!hydrated || Boolean(running) || !matches.length}
        >
          <Play aria-hidden="true" fill="currentColor" />
          {filter ? `Run ${matches.length}` : cases.length === 1 ? 'Run test' : 'Run all'}
        </button>
      </header>
      <div className="case-board">
        {example && (
          <div className="case-inputs">
            <div className="case-columns case-labels">
              {Object.keys(example.inputs).map((label) => (
                <span key={label}>{label}</span>
              ))}
            </div>
            {groups.map(({ items: group, example: sample }, index) => {
              const error = group.some((item) => results.get(item)?.passed === false)
              const passed = group.every((item) => results.get(item)?.passed)
              return (
                <button
                  key={group[0]?.title}
                  type="button"
                  className="case-columns"
                  aria-pressed={choice === index}
                  disabled={!hydrated}
                  onClick={() => setChoice(index)}
                >
                  {Object.entries(sample.inputs).map(([label, value]) => (
                    <span key={label}>{value}</span>
                  ))}
                  {error ? (
                    <CircleAlert className="case-error" aria-label="Failed" />
                  ) : passed ? (
                    <Check className="case-pass" aria-label="Passed" />
                  ) : (
                    <span aria-hidden="true" className="case-radio" />
                  )}
                </button>
              )
            })}
            <p aria-live="polite">{example.note}</p>
          </div>
        )}
        <div className="case-list">
          {example && (
            <div className="case-row case-labels">
              <span>{'attempts' in example ? 'Attempts' : 'Scenario'}</span>
              <span>
                {'attempts' in example
                  ? `Expected for ${Object.values(example.inputs)[0]}`
                  : 'Expected outcome'}
              </span>
            </div>
          )}
          {!shown.length && <p>No cases match this filter.</p>}
          {shown.map((item) => {
            const result = results.get(item)
            const busy = running === item
            const status = busy
              ? 'Running'
              : !result
                ? 'Run'
                : result.passed
                  ? 'Passed · Rerun'
                  : 'Failed · Rerun'
            return (
              <div className="case-item" key={item.title}>
                <button
                  type="button"
                  className="case-row"
                  onClick={() => run([item])}
                  aria-label={`${status} ${item.title}. ${item.example.outcome}`}
                  disabled={!hydrated || Boolean(running)}
                >
                  {'attempts' in item.example ? (
                    <span
                      className="case-attempts"
                      data-count={item.example.attempts.length}
                      aria-hidden="true"
                    >
                      {item.example.attempts.map((ok, i) => (
                        // biome-ignore lint/suspicious/noArrayIndexKey: attempts are identified by their position in the sequence.
                        <span key={i} data-ok={ok}>
                          {ok ? <Check /> : <X />}
                        </span>
                      ))}
                    </span>
                  ) : (
                    <span className="case-when">
                      {item.example.when}
                      <ArrowRight aria-hidden="true" />
                    </span>
                  )}
                  <span>{item.example.outcome}</span>
                  <span className="case-action" aria-hidden="true">
                    {busy ? (
                      <LoaderCircle />
                    ) : !result ? (
                      <Play fill="currentColor" />
                    ) : result.passed ? (
                      <Check className="case-pass" />
                    ) : (
                      <CircleAlert className="case-error" />
                    )}
                  </span>
                </button>
                {result && (detail === item || !result.passed) && (
                  <p className={result.passed ? '' : 'case-error'}>{result.text}</p>
                )}
              </div>
            )
          })}
        </div>
      </div>
      <footer>
        <span>Runs in your browser</span>
        <a className="case-source" href={`${site.sourceUrl}/e2e/fixtures/${first.module}`}>
          View tests <ArrowUpRight aria-hidden="true" />
        </a>
      </footer>
    </section>
  )
}
