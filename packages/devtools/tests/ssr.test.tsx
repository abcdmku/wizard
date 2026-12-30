// @vitest-environment node
/** Server rendering, where there is no window or document. */
import { inspect } from '@openwizard/core/inspect'
import { renderToString } from 'react-dom/server'
import { expect, it } from 'vitest'
import { Devtools, EventLog, StepInspector, Timeline, WizardGraph } from '../src'
import { Admin, EndpointExplorer, ScopeExplorer } from '../src/admin'
import { makeAPI } from './admin/fixture'
import { makeRun, pipeline } from './fixture'

it('renders the panel, open and closed, and each part on a server', async () => {
  expect(typeof document).toBe('undefined')
  const { run } = makeRun()
  await run.start()
  expect(renderToString(<Devtools source={run} />)).toContain('Waiting for the Form')
  expect(renderToString(<Devtools source={run} defaultView={{ open: true }} />)).toContain(
    'Steps of ingest',
  )
  expect(renderToString(<WizardGraph wizard={pipeline} />)).toContain('Await payment')
  expect(renderToString(<Timeline source={run} />)).toContain('type="range"')
  expect(renderToString(<EventLog events={run.log()} />)).toContain('Run started at form')
  expect(
    renderToString(<StepInspector source={run} step="form" graph={inspect(pipeline)} />),
  ).toContain('call run.next() to continue')
  run.dispose()
})

it('renders the admin screens on a server without a request', () => {
  const { document: api, requests } = makeAPI()
  expect(renderToString(<Admin document={api} />)).toContain('New subscription')
  expect(renderToString(<Admin document="/openapi.json" />)).toContain('Loading')
  expect(renderToString(<EndpointExplorer document={api} />)).toContain('Create a run of orders')
  expect(renderToString(<ScopeExplorer document={api} />)).toContain('orders:webhooks:write')
  expect(requests).toEqual([])
})
