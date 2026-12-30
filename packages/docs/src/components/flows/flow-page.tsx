import type { FlowEntry } from 'virtual:flows'
import { toFlowMap } from '@openwizard/core/inspect'
import { Link } from '@tanstack/react-router'
import { useEffect, useRef, useState } from 'react'
import { site } from '../../lib/site'
import { useStored } from '../../lib/use-stored'
import { FindStep } from '../map/find-step'
import { FlowMap } from '../map/flow-map'
import { DENSITIES, FLOW_VIEW, useFlowView } from '../map/flow-view'
import { stopKey } from '../map/run-stops'
import { SiteHeader } from '../site-header'
import { Choice, Toggle, ViewMenu } from '../ui/view-menu'
import { StepPanel } from './step-panel'

const count = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`

/** The selected step is part of the address, so a link in a review opens on it. */
function useLinkedStep(keys: ReadonlySet<string>) {
  const [selected, setSelected] = useState<string | null>(null)
  useEffect(() => {
    const read = () => {
      const path = decodeURIComponent(location.hash.slice(1)).split('/')
      const key = JSON.stringify(path)
      setSelected(keys.has(key) ? key : null)
    }
    read()
    window.addEventListener('hashchange', read)
    return () => window.removeEventListener('hashchange', read)
  }, [keys])
  const select = (key: string | null) => {
    setSelected(key)
    const hash = key === null ? '' : `#${encodeURI((JSON.parse(key) as string[]).join('/'))}`
    history.replaceState(history.state, '', location.pathname + location.search + hash)
  }
  return [selected, select] as const
}

export function FlowPage({ flow }: { readonly flow: FlowEntry }) {
  const { graph, slug, source, cases, routes } = flow
  const [keys] = useState(() => new Set(graph.nodes.map((node) => stopKey(node.path, node.id))))
  // Many parallel lines sit closer together, so the titles keep their room on a phone.
  const [lane] = useState(() => (toFlowMap(graph).lanes > 4 ? 15 : 24))
  const [selected, select] = useLinkedStep(keys)
  const settings = useStored('flow', FLOW_VIEW)
  const { density, focus, fold } = settings.value
  const view = useFlowView(graph, settings.value, selected)
  const isCompact = density === 'compact'
  const map = useRef<HTMLDivElement>(null)

  // A step chosen from the search or the side panel may be out of sight.
  // biome-ignore lint/correctness/useExhaustiveDependencies: the pressed row follows the selection
  useEffect(() => {
    map.current?.querySelector('[aria-pressed="true"]')?.scrollIntoView({ block: 'nearest' })
  }, [selected])
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented) select(null)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  return (
    <>
      <SiteHeader />
      <main className="flow-page">
        <Link to="/flows" className="flow-back">
          All flows
        </Link>
        <header className="flow-head">
          <div className="page-head">
            <h1>{graph.name}</h1>
            <p>{graph.description}</p>
          </div>
          <div className="flow-links">
            <a className="button button-line" href={`${site.repositoryUrl}/blob/main/${source}`}>
              Code
            </a>
            <a
              className="button button-line"
              href={`${site.repositoryUrl}/blob/main/docs/flows/${slug}.md`}
            >
              Guide
            </a>
          </div>
        </header>
        <div className="flow-split" data-hold="">
          <div className="frame">
            <div className="flow-tools">
              <FindStep
                query={view.query}
                matches={view.matches}
                total={graph.nodes.length}
                selected={selected}
                onQuery={view.setQuery}
                onSelect={select}
              />
              <ViewMenu onReset={settings.reset} isDefault={settings.isDefault}>
                <Choice
                  label="Density"
                  options={DENSITIES}
                  value={density}
                  onChange={(density) => settings.change({ density })}
                />
                <Toggle
                  label="Focus the path"
                  hint="Fade steps the selected one is not connected to"
                  isOn={focus}
                  onChange={(focus) => settings.change({ focus })}
                />
                {view.hasChildren && (
                  <Toggle
                    label="Fold child wizards"
                    hint="Show each one as a single row"
                    isOn={fold}
                    onChange={(fold) => settings.change({ fold })}
                  />
                )}
              </ViewMenu>
            </div>
            <div ref={map}>
              <FlowMap
                graph={graph}
                row={isCompact ? 36 : 54}
                lane={lane}
                brief={isCompact}
                selected={selected}
                onSelect={({ step }) => {
                  const key = stopKey(step.path, step.id)
                  select(key === selected ? null : key)
                }}
                faded={view.faded}
                collapsed={view.collapsed}
                onFold={view.fold}
              />
            </div>
            <p className="flow-key">
              <svg width="26" height="8" aria-hidden="true">
                <path className="rail" d="M0 4H26" />
              </svg>
              Always runs
              <svg width="26" height="8" aria-hidden="true">
                <path className="rail rail-optional" d="M0 4H26" />
              </svg>
              Runs if something picks it
            </p>
          </div>
          <StepPanel graph={graph} selected={selected} onSelect={select} />
        </div>
        <section className="flow-tests">
          <h2>{count(cases.length, 'test case')}</h2>
          <p>
            Each case runs this wizard in a browser with fake services. The planner also checks{' '}
            {count(routes, 'route')} through the map.
          </p>
          <ul>
            {cases.map((title) => (
              <li key={title}>{title}</li>
            ))}
          </ul>
        </section>
      </main>
    </>
  )
}
