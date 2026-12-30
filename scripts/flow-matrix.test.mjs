import assert from 'node:assert/strict'
import { test } from 'node:test'
import { matrix } from '../e2e/matrix.ts'

test('executes one typed fixture per combination in predictable order', () => {
  const cases = matrix({ country: ['DE', 'US'], members: [1, 2], trial: [true, false] })
  assert.equal(cases.length, 8)
  assert.deepEqual(cases[1], { country: 'DE', members: 1, trial: false })
  assert.deepEqual(cases[7], { country: 'US', members: 2, trial: false })
  assert.deepEqual(matrix({}), [{}])
  assert.throws(() => matrix({ status: [] }), /status/)
})
