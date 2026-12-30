import { expect, it } from 'vitest'
import { resolveBasePath } from './build-environment.mjs'

const actions = { GITHUB_ACTIONS: 'true', GITHUB_REPOSITORY: 'abcdmku/wizard' }

it('uses the same project path in Vite and its separate postbuild process', () => {
  expect(resolveBasePath({ ...actions, NODE_ENV: 'production' })).toBe('/wizard/')
  expect(resolveBasePath(actions)).toBe('/wizard/')
})

it('keeps local and user sites at the root and respects an explicit path', () => {
  expect(resolveBasePath({})).toBe('/')
  expect(resolveBasePath({ ...actions, NODE_ENV: 'development' })).toBe('/')
  expect(resolveBasePath({ ...actions, GITHUB_REPOSITORY: 'a/a.github.io' })).toBe('/')
  expect(resolveBasePath({ ...actions, DOCS_BASE: '/preview/' })).toBe('/preview/')
})
