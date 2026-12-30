import { inspect } from '@openwizard/core/inspect'
import { expect, it } from 'vitest'
import { stopKey } from '../../src/components/map/run-stops'
import { findStepSources } from '../../src/components/map/step-source'
import { samples } from '../../src/components/playground/samples'

const linesOf = (id: string) => {
  const sample = samples.find((sample) => sample.id === id)
  if (!sample) throw new Error(`No example ${id}`)
  const sources = findStepSources(sample.files, inspect(sample.wizard))
  return (path: string[], step: string) => {
    const source = sources.find(({ key }) => key === stopKey(path, step))
    if (!source) return undefined
    const content = sample.files.find(({ name }) => name === source.file)?.content ?? ''
    const lines = content.split('\n').slice(source.firstLine - 1, source.lastLine)
    return lines.map((line) => line.trim())
  }
}

it('finds the code of every step in every example', () => {
  for (const { files, wizard } of samples) {
    const graph = inspect(wizard)
    expect(findStepSources(files, graph)).toHaveLength(graph.nodes.length)
  }
})

it('spans a step from its name to its closing bracket', () => {
  const lines = linesOf('03-non-recoverable-compensation')([], 'charge')
  expect(lines?.[0]).toBe('charge: step({')
  expect(lines?.at(-1)).toBe('}),')
  expect(lines?.join(' ')).not.toContain('confirmed: step')
})

it('looks for a step inside its own wizard when two wizards share an id', () => {
  const find = linesOf('09-mermaid')
  expect(find(['fulfil'], 'done')?.join(' ')).toContain('Returns the tracking ID to checkout.')
  expect(find([], 'done')).toBeUndefined()
})

it('ignores brackets inside strings, templates and comments', () => {
  const content = [
    "const w = defineWizard({ name: 'w' }, ({ step, steps }) => {",
    "  const a = step({ run: () => ') }' }) // )",
    '  const b = step({ run: () => `${[1].map((n) => `)${n}`)} }` })',
    '  return steps({ a, b })',
    '})',
  ].join('\n')
  const node = (id: string) => ({ id, path: [], kind: 'step' as const, hooks: [] })
  const graph = { ...inspect(samples[0].wizard), name: 'w', nodes: [node('a'), node('b')] }
  expect(
    findStepSources([{ name: 'w.ts', content }], graph).map((s) => [s.firstLine, s.lastLine]),
  ).toEqual([
    [2, 2],
    [3, 3],
  ])
})
