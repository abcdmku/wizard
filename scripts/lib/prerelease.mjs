import assert from 'node:assert/strict'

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

// A prerelease must never move latest away from a stable or newer version.
export function shouldPromote({ latest, next }, version) {
  const from = prerelease.exec(latest)
  const to = prerelease.exec(version)
  if (!from || !to || from[1] !== to[1] || Number(from[2]) >= Number(to[2])) return false
  assert.equal(next, version, 'Check the next tag before promoting this package')
  return true
}
