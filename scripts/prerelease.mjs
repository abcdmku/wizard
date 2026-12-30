import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readdirSync, readFileSync } from 'node:fs'
import { checkPlan, shouldPromote } from './lib/prerelease.mjs'

const read = (file) => JSON.parse(readFileSync(file, 'utf8'))
const version = read('packages/core/package.json').version
assert.equal(process.env.GITHUB_REF, `refs/tags/v${version}`)

const [command, file] = process.argv.slice(2)
if (command === 'check') {
  checkPlan(read(file).plan, version)
} else if (command === 'promote') {
  // Include packages published in an earlier attempt if a job is retried.
  for (const dir of readdirSync('packages', { withFileTypes: true })) {
    if (!dir.isDirectory()) continue
    const pkg = read(`packages/${dir.name}/package.json`)
    if (pkg.private || pkg.version !== version) continue
    assert.match(pkg.name, /^@openwizard\/[a-z0-9-]+$/)
    const readTags = () => {
      const tags = execFileSync('npm', ['view', pkg.name, 'dist-tags', '--prefer-online', '--json'])
      return JSON.parse(tags.toString())
    }
    console.log(`Checking npm tags for ${pkg.name}@${version}`)
    if (await shouldPromote(version, readTags)) {
      execFileSync('npm', ['dist-tag', 'add', `${pkg.name}@${version}`, 'latest'], {
        stdio: 'inherit',
      })
    }
  }
} else {
  throw new Error('Expected check or promote')
}
