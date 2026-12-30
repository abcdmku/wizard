import assert from 'node:assert/strict'
import { setTimeout as sleep } from 'node:timers/promises'

const prerelease = /^(\d+\.\d+\.\d+)-next\.(\d+)$/

export function checkPlan(plan, version) {
  assert.match(version, prerelease)
  for (const entry of plan.flat()) {
    if (entry.kind === 'tag-only') continue
    assert.equal(entry.kind, 'publish')
    assert.match(entry.name, /^@openwizard\/[a-z0-9-]+$/)
    assert.equal(entry.version, version, entry.name)
    assert.equal(entry.access, 'public', entry.name)
    assert.equal(entry.tag, 'next', entry.name)
  }
}

function earlierInSeries(tag, target) {
  const from = prerelease.exec(tag)
  return from && from[1] === target[1] && Number(from[2]) < Number(target[2])
}

// npm can accept a publish several minutes before the version is installable.
export async function shouldPromote(version, readTags, wait = sleep) {
  const target = prerelease.exec(version)
  assert.ok(target, 'Expected a next prerelease')
  for (let retry = 0; ; retry++) {
    const { latest, next } = readTags()
    if (!earlierInSeries(latest, target)) return false
    if (next === version) return true
    if (retry >= 40 || !earlierInSeries(next, target)) {
      throw new Error(`Expected next tag ${version}, found ${next}. Leaving latest unchanged.`)
    }
    await wait(15_000)
  }
}
