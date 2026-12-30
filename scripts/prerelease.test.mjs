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

const previous = '0.1.0-next.1'
const pending = { latest: previous, next: previous }
const ready = { latest: previous, next: version }
const noWait = () => assert.fail('unexpected retry')

test('only advance latest within the same prerelease series after next is visible', async () => {
  assert.ok(await shouldPromote(version, () => ready, noWait))
  await assert.rejects(
    shouldPromote(version, () => ({ ...ready, next: '0.1.0-next.3' }), noWait),
    /next tag/,
  )
  for (const latest of [undefined, '0.1.0', '0.2.0-next.1', '0.1.0-next.10', version]) {
    assert.equal(await shouldPromote(version, () => ({ latest, next: version }), noWait), false)
  }
})

test('allow for npm scanning and recheck latest on every read', async () => {
  for (const latest of [previous, '0.1.0', version]) {
    const reads = [pending, pending, { latest, next: version }]
    let waits = 0
    const promote = await shouldPromote(
      version,
      () => reads.shift(),
      () => {
        waits++
      },
    )
    assert.equal(waits, 2)
    assert.equal(promote, latest === previous)
  }
})

test('fail without promotion when npm never exposes the release', async () => {
  let waits = 0
  await assert.rejects(
    shouldPromote(
      version,
      () => pending,
      () => {
        waits++
      },
    ),
    /next tag/,
  )
  assert.ok(waits > 0 && waits <= 40)
})
