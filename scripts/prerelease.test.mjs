import assert from 'node:assert/strict'
import { test } from 'node:test'
import { checkPlan, shouldPromote } from './lib/prerelease.mjs'

const version = '0.1.0-next.2'
const core = { kind: 'publish', name: '@openwizard/core', version, tag: 'next', access: 'public' }

test('the whole plan must match the npm scope, Git tag and release channel', () => {
  const check = (change) => checkPlan([[core], [{ ...core, ...change }]], version)
  check({ name: '@openwizard/devtools' })
  for (const change of [
    { name: '@someone/another-package' },
    { version: '0.1.0-next.1' },
    { access: 'restricted' },
    { tag: 'latest' },
  ]) {
    assert.throws(() => check(change))
  }
  assert.throws(() => checkPlan([], '1.0.0'))
})

test('only advance latest within the same prerelease series after next is visible', () => {
  const previous = '0.1.0-next.1'
  assert.ok(shouldPromote({ latest: previous, next: version }, version))
  assert.throws(() => shouldPromote({ latest: previous, next: previous }, version))
  for (const latest of [undefined, '0.1.0', '0.2.0-next.1', '0.1.0-next.10', version]) {
    assert.equal(shouldPromote({ latest, next: version }, version), false)
  }
})
