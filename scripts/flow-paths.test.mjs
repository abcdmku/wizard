import assert from 'node:assert/strict'
import { test } from 'node:test'
import { planPaths, stepName } from './lib/flow-paths.mjs'

function node(id, props = {}, path = []) {
  return { id, path, kind: 'step', hooks: [], ...props }
}

function link(from, to, kind = 'next', path = []) {
  return { from, to, kind, path }
}

function need(from, to, mode = 'all', alias = from) {
  return { ...link(from, to, 'needs'), mode, alias }
}

test('crosses independent decisions, respects join modes and ignores inactive decisions', () => {
  const graph = {
    nodes: [
      node('start'),
      node('a'),
      node('b'),
      node('left'),
      node('right'),
      node('extra', { hooks: ['when'] }),
      node('onlyWithExtra'),
      node('join'),
      node('unreachable', { waitsFor: ['x', 'y'] }),
    ],
    edges: [
      link(null, 'start', 'start'),
      link('start', 'a'),
      link('start', 'b'),
      link('a', 'left', 'route'),
      link('a', 'right', 'route'),
      link('b', 'extra'),
      need('extra', 'onlyWithExtra'),
      need('extra', 'join', 'optional'),
      need('left', 'join', 'any', 'selected'),
      need('right', 'join', 'any', 'selected'),
      need('a', 'right'),
    ],
  }
  const plan = planPaths(graph)
  assert.deepEqual(plan, planPaths(graph))
  assert.equal(plan.limited, false)
  assert.equal(plan.cases.length, 4)
  assert.equal(new Set(plan.cases.map((item) => item.title)).size, 4)
  for (const { steps } of plan.cases) {
    assert.notEqual(steps.includes('left'), steps.includes('right'))
    assert.equal(steps.includes('extra'), steps.includes('onlyWithExtra'))
    assert.equal(steps.filter((name) => name === 'join').length, 1)
    assert.ok(!steps.includes('unreachable'))
  }
})

test('waits, timeouts and fallback edges branch only when reached', () => {
  const plan = planPaths({
    nodes: [
      node('wait', { waitsFor: ['ok', 'failed'] }),
      node('expired'),
      node('work'),
      node('normal'),
      node('recover'),
      node('blocked'),
      node('close'),
    ],
    edges: [
      link(null, 'wait', 'start'),
      link('wait', 'expired', 'timeout'),
      need('wait', 'work'),
      link('work', 'normal'),
      link('work', 'recover', 'fallback'),
      need('work', 'blocked'),
      need('blocked', 'close', 'optional'),
    ],
  })
  assert.equal(plan.cases.length, 5)
  assert.deepEqual(plan.coverage, { total: 4, covered: 4, missing: [] })
  assert.equal(plan.cases.filter((item) => item.title.includes('ok')).length, 2)
  assert.equal(plan.cases.filter((item) => item.title.includes('failed')).length, 2)
  assert.equal(plan.cases.filter((item) => item.title.includes('fallback')).length, 2)
  for (const { steps } of plan.cases) {
    assert.notEqual(steps.includes('expired'), steps.includes('work'))
    assert.equal(steps.includes('normal'), steps.includes('blocked'))
    assert.equal(steps.includes('close'), true)
  }
})

test('an untaken branch skips its successors and can release an optional join', () => {
  const { cases } = planPaths({
    nodes: ['gate', 'buy', 'return', 'refund', 'finish'].map((id) => node(id)),
    edges: [
      link(null, 'gate', 'start'),
      link('gate', 'buy', 'route'),
      link('gate', 'return', 'route'),
      link('return', 'refund'),
      need('refund', 'finish', 'optional'),
    ],
  })
  assert.deepEqual(
    cases.map((item) => item.steps),
    [
      ['gate', 'buy', 'finish'],
      ['gate', 'return', 'refund', 'finish'],
    ],
  )
})

test('keeps children scoped to the branch that starts them, even with slash IDs', () => {
  const path = ['pack']
  assert.equal(stepName(path, 'label'), 'pack / label')
  assert.equal(stepName([], 'pack / label'), 'pack \\/ label')
  const plan = planPaths({
    nodes: [
      node('gate'),
      node('pack', { kind: 'child', child: { name: 'shipping' } }),
      node('pack / label'),
      node('label', { waitsFor: ['mail', 'courier'] }, path),
    ],
    edges: [
      link(null, 'gate', 'start'),
      link('gate', 'pack', 'route'),
      link('gate', 'pack / label', 'route'),
      link(null, 'label', 'start', path),
    ],
  })
  assert.equal(plan.cases.length, 3)
  assert.equal(plan.cases.filter((c) => c.steps.includes('pack / label')).length, 2)
  assert.equal(plan.cases.filter((c) => c.steps.includes('pack')).length, 2)
})

test('a second arrival from a parallel branch is a merge, not a loop', () => {
  const plan = planPaths({
    nodes: ['fork', 'fast', 'slow', 'extra', 'join'].map((id) => node(id)),
    edges: [
      link(null, 'fork', 'start'),
      link('fork', 'fast'),
      link('fork', 'slow'),
      link('fast', 'join'),
      link('slow', 'extra'),
      link('extra', 'join'),
    ],
  })
  assert.equal(plan.limited, false)
  assert.equal(plan.cases[0].steps.filter((id) => id === 'join').length, 1)
})

test('a child loop cannot produce the output required by its parent', () => {
  const path = ['review']
  const plan = planPaths({
    nodes: [
      node('review', { kind: 'child', child: { name: 'review' } }),
      node('publish'),
      node('read', {}, path),
      node('done', {}, path),
    ],
    edges: [
      link(null, 'review', 'start'),
      need('review', 'publish'),
      link(null, 'read', 'start', path),
      link('read', 'read', 'route', path),
      link('read', 'done', 'route', path),
    ],
  })
  assert.equal(plan.limited, true)
  assert.deepEqual(
    plan.cases.map((item) => item.steps),
    [
      ['review', 'review / read', 'review / read'],
      ['review', 'review / read', 'review / done', 'publish'],
    ],
  )
})

test('an unmet requirement blocks alternate work but an explicit next still follows a guard', () => {
  const { cases } = planPaths({
    nodes: [node('gate', { hooks: ['when'] }), node('work'), node('blocked'), node('recovery')],
    edges: [
      link(null, 'gate', 'start'),
      link('gate', 'work'),
      need('gate', 'blocked'),
      link('work', 'recovery', 'fallback'),
      need('work', 'recovery'),
    ],
  })
  assert.equal(cases.length, 4)
  // On success the plain need itself activates recovery. On fallback there is no output.
  assert.ok(
    cases.every(
      ({ steps, title }) =>
        steps.includes('work') && steps.includes('recovery') !== title.includes('fallback'),
    ),
  )
  assert.ok(cases.every(({ steps }) => steps.includes('gate') === steps.includes('blocked')))
})

test('dense cycles yield bounded witnesses for each edge and event with explicit limits', () => {
  const ids = Array.from({ length: 10 }, (_, i) => 'room' + i)
  const events = ['a', 'b', 'c', 'd', 'e'].map((e) => 'event.' + e)
  const graph = {
    nodes: ids.map((id) => node(id, { waitsFor: events })),
    edges: [
      link(null, ids[0], 'start'),
      ...ids.flatMap((from) => ids.map((to) => link(from, to, 'route'))),
    ],
  }
  const plan = planPaths(graph)
  assert.equal(plan.limited, true)
  assert.deepEqual(plan.coverage, { total: 150, covered: 150, missing: [] })
  assert.match(plan.notes.join(' '), /loop/i)
  assert.match(plan.notes.join(' '), /256/)
  assert.ok(plan.cases.length <= 256)
  for (const id of ids) {
    const next = new Set()
    const observed = new Set()
    for (const { steps, choices } of plan.cases) {
      const i = steps.indexOf(id)
      if (i < 0 || i === steps.length - 1) continue
      next.add(steps[i + 1])
      for (const event of events) {
        if (choices.some((s) => s.includes(id) && s.includes(event))) observed.add(event)
      }
    }
    assert.equal(next.size, ids.length)
    assert.equal(observed.size, events.length)
  }
})

test('reports truncation and unknown targets without fabricating steps', () => {
  const graph = {
    nodes: [node('a', { waitsFor: ['a', 'b', 'c'], dynamicNext: true }), node('b')],
    edges: [link(null, 'a', 'start')],
  }
  const plan = planPaths(graph, { maxCases: 2 })
  assert.equal(plan.cases.length, 2)
  assert.deepEqual(plan.coverage, { total: 3, covered: 2, missing: ['a receives c'] })
  assert.equal(plan.limited, true)
  assert.match(plan.notes.join(' '), /target/i)
  assert.match(plan.notes.join(' '), /2/)
  assert.ok(plan.cases.every((item) => item.steps.length === 1))
  assert.throws(() => planPaths(graph, { maxCases: 0 }), RangeError)
})

test('coverage counts decisions by identity, including unreachable child branches', () => {
  const path = ['review']
  const { coverage } = planPaths({
    nodes: [
      node('gate'),
      node('first → second'),
      node('gate → first'),
      node('second'),
      node('review', { kind: 'child', child: { name: 'review' } }),
      node('wait', { waitsFor: ['paid'] }, path),
      node('help', {}, path),
    ],
    edges: [
      link(null, 'gate', 'start'),
      link('gate', 'first → second', 'route'),
      link('gate → first', 'second', 'route'),
      link(null, 'wait', 'start', path),
      link('wait', 'help', 'timeout', path),
      link('wait', 'help', 'fallback', path),
    ],
  })
  assert.equal(coverage.total, 5)
  assert.equal(coverage.covered, 1)
  assert.deepEqual(
    new Set(coverage.missing),
    new Set([
      'gate → first → second',
      'review / wait receives paid',
      'review / wait timeout → review / help',
      'review / wait fallback → review / help',
    ]),
  )
})

test('walks long deterministic paths without recursion', () => {
  const nodes = Array.from({ length: 12000 }, (_, i) => node(String(i)))
  const edges = nodes.map(({ id }, i) => (i ? link(String(i - 1), id) : link(null, id, 'start')))
  assert.equal(planPaths({ nodes, edges }).cases[0].steps.length, nodes.length)
})
