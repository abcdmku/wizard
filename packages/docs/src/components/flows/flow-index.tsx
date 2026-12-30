import { type FlowEntry, flows } from 'virtual:flows'
import { type Manifest, toFlowMap } from '@openwizard/core/inspect'
import { Link } from '@tanstack/react-router'
import { Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Rails } from '../map/rails'
import { SiteHeader } from '../site-header'

/** What a flow can show a reader, by the facts in its manifest. */
const TRAITS: ReadonlyArray<readonly [name: string, has: (graph: Manifest) => boolean]> = [
  ['Forms', ({ nodes }) => nodes.some((step) => step.kind === 'view')],
  ['Events', ({ nodes }) => nodes.some((step) => step.waitsFor)],
  ['Branches', ({ edges }) => edges.some((edge) => edge.kind === 'route')],
  ['Retries', ({ nodes }) => nodes.some((step) => step.retry)],
  ['Undo', ({ nodes }) => nodes.some((step) => step.compensable)],
  ['Child wizards', ({ nodes }) => nodes.some((step) => step.child)],
]

const isSystem = (flow: FlowEntry) => flow.source.startsWith('systems/')
const groups = [
  ['Examples', flows.filter((flow) => !isSystem(flow))],
  ['Whole systems', flows.filter(isSystem)],
] as const

export function FlowIndex() {
  const [query, setQuery] = useState('')
  const [trait, setTrait] = useState<string | null>(null)
  const has = TRAITS.find(([name]) => name === trait)?.[1]
  const text = query.trim().toLowerCase()
  const isShown = ({ graph }: FlowEntry) =>
    (!has || has(graph)) &&
    [graph.name, graph.description, ...graph.nodes.map((step) => step.id)].some((part) =>
      part?.toLowerCase().includes(text),
    )
  const shown = groups.map(([title, entries]) => [title, entries.filter(isShown)] as const)
  const count = shown.reduce((sum, [, entries]) => sum + entries.length, 0)
  return (
    <>
      <SiteHeader />
      <main className="flow-index">
        <header className="page-head">
          <h1>Flows</h1>
          <p>
            The {flows.length} wizards in this repository, each drawn from its code. A solid line
            always runs. A dashed line runs only when a step, a deadline or a failure picks it.
          </p>
        </header>
        <div className="flow-filter">
          <label className="find-step">
            <Search aria-hidden="true" />
            <input
              type="search"
              value={query}
              placeholder="Filter by name or step"
              onChange={(event) => setQuery(event.target.value)}
            />
          </label>
          <fieldset aria-label="Show flows with">
            {TRAITS.map(([name]) => (
              <button
                key={name}
                type="button"
                aria-pressed={trait === name}
                onClick={() => setTrait(trait === name ? null : name)}
              >
                {name}
              </button>
            ))}
          </fieldset>
          <output>
            {count} of {flows.length}
          </output>
        </div>
        {shown.map(([title, entries]) =>
          entries.length ? (
            <section key={title}>
              <header>
                <h2>{title}</h2>
                <span>Steps</span>
                <span>Tests</span>
              </header>
              <ul>
                {entries.map((flow) => (
                  <Row key={flow.slug} flow={flow} />
                ))}
              </ul>
            </section>
          ) : null,
        )}
        {count === 0 && <p className="flow-none">No flow matches. Clear a filter to see more.</p>}
      </main>
    </>
  )
}

function Row({ flow }: { readonly flow: FlowEntry }) {
  const { slug, graph, cases } = flow
  const map = useMemo(() => toFlowMap(graph, { row: 24, lane: 13, direction: 'across' }), [graph])
  return (
    <li>
      <Link to="/flows/$slug" params={{ slug }} preload="intent">
        <span className="flow-about-row">
          <strong>{graph.name}</strong>
          {graph.description}
        </span>
        <span className="flow-strip">
          <Rails {...map} radius={3.5} />
        </span>
        <span className="flow-count">{graph.nodes.length}</span>
        <span className="flow-count">{cases.length}</span>
      </Link>
    </li>
  )
}
