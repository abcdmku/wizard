import assert from 'node:assert/strict'
import { test } from 'node:test'
import { describeRoute } from './lib/flow-routes.mjs'

const node = (id, extra = {}) => ({ id, path: [], kind: 'step', hooks: [], ...extra })
const edge = (from, to, kind, path = []) => ({ from, to, kind, path })
const graph = {
  nodes: [
    node('wait', { waitsFor: ['paid'], start: true }),
    node('askBank', { label: 'Ask the bank' }),
    node('ship/it', { path: ['askBank'], hooks: ['when'] }),
    node('late'),
  ],
  edges: [
    edge('wait', 'askBank', 'route'),
    edge('wait', 'late', 'timeout'),
    edge('askBank', 'late', 'fallback'),
  ],
}

test('says at each stop what the route selects there, with the names on the map', () => {
  const route = describeRoute(graph)({
    steps: ['wait', 'askBank'],
    choices: ['wait receives paid', 'wait → askBank', 'Skip askBank / ship\\/it'],
  })
  assert.deepEqual(route, {
    title: 'Wait receives paid, Wait goes to Ask the bank, Ship/it is skipped',
    steps: ['["wait"]', '["askBank"]'],
    choices: [
      { step: '["wait"]', text: 'receives paid' },
      { step: '["wait"]', text: 'goes to Ask the bank' },
      { step: '["askBank","ship/it"]', text: 'is skipped' },
    ],
    tracks: ['["wait"] ["askBank"]'],
  })
})

test('follows deadlines and failures, and rejects a decision the graph does not declare', () => {
  const describe = describeRoute(graph)
  const { choices, tracks } = describe({
    steps: ['wait', 'late'],
    choices: ['wait timeout → late', 'askBank fallback → late'],
  })
  assert.deepEqual(
    choices.map((choice) => choice.text),
    ['times out, then Late', 'runs out of attempts, then Late'],
  )
  assert.deepEqual(tracks, ['["wait"] ["late"]', '["askBank"] ["late"]'])
  assert.throws(() => describe({ steps: [], choices: ['wait → nowhere'] }), /nowhere/)
})
