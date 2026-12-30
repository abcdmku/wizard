/** A page that drives a run, with the devtools docked over it. */
import { Devtools, type DevtoolsFocus, type RenderValue } from '@openwizard/devtools'
import { useEffect, useState, useSyncExternalStore } from 'react'
import { NO_OPTIONS, type Options, propsOf } from './options'
import { Playground } from './Playground'
import { type Demo, type Scenario, type ScenarioName, scenarios } from './scenarios'

export function App({ first = 'order' }: { first?: ScenarioName }) {
  const [name, setName] = useState<ScenarioName>(first)
  const scenario: Scenario = scenarios[name]
  const demo = useDemo(scenario)
  const [options, setOptions] = useState<Options>(NO_OPTIONS)
  return (
    <main className="page">
      <header>
        <h1>Devtools</h1>
        <div className="flows">
          {Object.entries(scenarios).map(([key, { title }]) => (
            <button
              key={key}
              type="button"
              aria-pressed={key === name}
              onClick={() => setName(key as ScenarioName)}
            >
              {title}
            </button>
          ))}
        </div>
      </header>
      <p className="about">{scenario.about}</p>
      <Controls key={name} scenario={scenario} demo={demo} />
      <Playground options={options} onChange={setOptions} />
      <div className={options.isBranded ? 'branded' : undefined}>
        {demo && (
          <Devtools
            key={`${name}:${options.isForgetful}`}
            source={demo.run}
            context={demo.context}
            defaultView={{ open: true }}
            {...propsOf(options)}
            {...(options.hasRetry ? { actions: retryButton(demo) } : {})}
            {...(options.hasValues ? { renderValue: asTable } : {})}
          />
        )}
      </div>
    </main>
  )
}

/** One run per scenario, disposed of when the reader picks another. */
function useDemo(scenario: Scenario): Demo | undefined {
  const [demo, setDemo] = useState<Demo>()
  useEffect(() => {
    const next = scenario.create()
    setDemo(next)
    return () => {
      setDemo(undefined)
      next.dispose()
    }
  }, [scenario])
  return demo
}

function useStatus(demo: Demo | undefined): string {
  const read = () => demo?.run.getState().status ?? 'idle'
  return useSyncExternalStore((listener) => demo?.run.subscribe(listener) ?? (() => {}), read, read)
}

/** The buttons a person can press at this point of the run. */
function Controls({ scenario, demo }: { scenario: Scenario; demo: Demo | undefined }) {
  const status = useStatus(demo)
  const [isBroken, setBroken] = useState(false)
  useEffect(() => scenario.setBroken(isBroken), [scenario, isBroken])
  const moves = demo?.moves() ?? []
  const isOver = status === 'done' || status === 'failed'
  return (
    <div className="controls">
      {status === 'idle' && <Action label="Start the run" onPress={async () => demo?.start()} />}
      {isOver && <Action label="Clear the run" onPress={async () => demo?.reset()} />}
      {moves.map(({ label, press }) => (
        <Action key={label} label={label} onPress={press} />
      ))}
      {!isOver && status !== 'idle' && moves.length === 0 && (
        <button type="button" disabled>
          Working
        </button>
      )}
      <label>
        <input
          type="checkbox"
          checked={isBroken}
          onChange={(event) => setBroken(event.target.checked)}
        />
        {scenario.fault}
      </label>
    </div>
  )
}

function Action({ label, onPress }: { label: string; onPress: () => Promise<unknown> }) {
  return (
    <button type="button" onClick={() => void onPress()}>
      {label}
    </button>
  )
}

/** The app's own button in the header of the panel. */
const retryButton =
  (demo: Demo) =>
  ({ status, isPast }: DevtoolsFocus) => (
    <button
      type="button"
      disabled={isPast || status !== 'halted'}
      onClick={() => void demo.retry()}
    >
      Retry
    </button>
  )

/** Flat objects as rows of a table. Everything else keeps the JSON view. */
const asTable: RenderValue = (value) => {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) return undefined
  return (
    <table className="values">
      <tbody>
        {Object.entries(value).map(([key, field]) => (
          <tr key={key}>
            <th>{key}</th>
            <td>{typeof field === 'object' ? JSON.stringify(field) : String(field)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}
