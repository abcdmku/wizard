/** What the build script wrote: every workflow, its cases and its routes. */
import { type FlowMapStop, type ManifestStep, toFlowMap } from '@openwizard/core/inspect'
import type { Flow, Route, Run } from '../types'
import { stopKey } from './keys'

declare const catalog: Flow[]

/** An outcome that a workflow declares at one of its steps. */
export interface Choice {
  readonly step: string
  readonly text: string
  /** What a recording has to contain when a case took it. */
  readonly event?: string
  readonly track?: string
}

export interface FlowInfo {
  readonly flow: Flow
  readonly runs: readonly Run[]
  readonly routes: readonly Route[]
  readonly steps: ReadonlyMap<string, ManifestStep>
  readonly titles: ReadonlyMap<string, string>
  /** Steps that run a child wizard. */
  readonly children: readonly string[]
  readonly choices: readonly Choice[]
}

export const keyOf = (stop: Pick<FlowMapStop, 'step'>) => stopKey(stop.step.path, stop.step.id)

/** The routes take every declared outcome, so together they list them all. */
function choicesOf(steps: ReadonlyMap<string, ManifestStep>, routes: readonly Route[]) {
  const found = new Map<string, Choice>()
  for (const route of routes) {
    for (const { step, text } of route.choices) {
      const id = `${step} ${text}`
      if (found.has(id)) continue
      const event = steps.get(step)?.waitsFor?.find((name) => text === `receives ${name}`)
      const track = event ? undefined : route.tracks.find((name) => name.startsWith(`${step} `))
      if (event) found.set(id, { step, text, event })
      else if (track) found.set(id, { step, text, track })
    }
  }
  return [...found.values()]
}

function read(flow: Flow): FlowInfo {
  const runs = flow.cases.filter((item) => item.kind === 'run')
  const routes = flow.cases.filter((item) => item.kind === 'route')
  const { stops } = toFlowMap(flow.graph)
  const steps = new Map(stops.map((stop) => [keyOf(stop), stop.step]))
  let choices: readonly Choice[] | undefined
  return {
    flow,
    runs,
    routes,
    steps,
    titles: new Map(stops.map((stop) => [keyOf(stop), stop.title])),
    children: stops.filter((stop) => stop.step.child).map(keyOf),
    // Hundreds of routes are read when a case has finished, not before the first paint.
    get choices() {
      choices ??= choicesOf(steps, routes)
      return choices
    },
  }
}

export const flows: readonly FlowInfo[] = catalog.map(read)
export const allRuns = flows.flatMap((info) => info.runs)

const bySlug = new Map(flows.map((info) => [info.flow.slug, info]))
const byRun = new Map(flows.flatMap((info) => info.runs.map((item) => [item, info])))

export const findFlow = (slug: string) => bySlug.get(slug)

export function flowOf(item: Run): FlowInfo {
  const info = byRun.get(item)
  if (!info) throw new Error(`Unknown case ${item.id}`)
  return info
}

/** `refund/run/3` without the workflow. */
export const placeOf = (item: Run | Route) => item.id.slice(item.id.indexOf('/') + 1)

export const fixtureOf = (item: Run) => `e2e/fixtures/${item.module}`
