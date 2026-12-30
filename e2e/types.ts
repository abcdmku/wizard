import type { AnyWizardDefinition } from '@openwizard/core'
import type { Manifest } from '@openwizard/core/inspect'
import type { watchCase } from './recorder'

/** One isolated execution of a real exported definition against local services. */
export interface RuntimeCase {
  wizard: AnyWizardDefinition
  title: string
  /** The inputs shared by a group of cases and the expected result of this case. */
  example: {
    inputs: Record<string, string>
    note: string
    outcome: string
  } & ({ attempts: boolean[] } | { when: string })
  run(): Promise<string>
}

/** A runtime case: the function to call is `suites[module][index]`. */
export interface Run {
  kind: 'run'
  id: string
  title: string
  module: string
  index: number
}

/** One declared way through a workflow. Steps are named by `stopKey`. */
export interface Route {
  kind: 'route'
  id: string
  title: string
  steps: string[]
  /** What each decision on the way selects, in words. */
  choices: { step: string; text: string }[]
  /** The optional lines it follows, named by `trackKey`. */
  tracks: string[]
}

export type Scenario = Run | Route

export interface Flow {
  slug: string
  source: string
  graph: Manifest
  /** Why the routes are a sample, in sentences. Empty when they are complete. */
  notes: string[]
  coverage: { total: number; covered: number; missing: string[] }
  cases: Scenario[]
}

/** What `runtime.js` puts on the page. It loads when the first case runs. */
export interface Tests {
  suites: Record<string, RuntimeCase[]>
  watchCase: typeof watchCase
}
