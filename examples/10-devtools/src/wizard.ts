/** The run this page drives, over fake services that take real time. */
import type { Run } from '@openwizard/core'
import { type Deps, type Faults, makeDeps, pipeline } from './pipeline'

export { pipeline }
export const context = { source: 'crm-export' }
export const faults: Faults = { isEnrichmentDown: false }

export function createPipelineRun(deps: Deps = makeDeps(900, faults)): Run<typeof pipeline> {
  return pipeline.create(context, { deps, logSize: 1_000 })
}
