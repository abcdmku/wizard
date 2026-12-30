import { expect, it } from 'vitest'
import { StepGraph } from '../../src/authoring/compile/graph'

it('checks long chains without using the JavaScript call stack and preserves cycle order', () => {
  const ids = Array.from({ length: 12_000 }, (_, i) => String(i))
  const graph = new StepGraph(ids)
  for (let i = 1; i < ids.length; i++) {
    graph.needs(String(i - 1), [String(i)])
  }
  graph.needs('11999', ['11998', '11999'])
  expect(graph.dependencyCycles()).toEqual([
    ['11998', '11999', '11998'],
    ['11999', '11999'],
  ])
})
