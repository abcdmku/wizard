import ts from 'typescript'
import { expect, it } from 'vitest'
import { sourceLine } from '../../src/components/playground/source-map'

it('leads a line of the emitted JavaScript back to the TypeScript above removed types', () => {
  const source = [
    'interface Order {',
    '  total: number',
    '}',
    'const order: Order = { total: 1 }',
    '',
    "if (order.total > 0) throw new Error('too much')",
  ].join('\n')
  const { outputText, sourceMapText = '' } = ts.transpileModule(source, {
    compilerOptions: { sourceMap: true, target: ts.ScriptTarget.ESNext },
  })
  const lines = outputText.split('\n')
  const line = lines.findIndex((text) => text.includes('throw')) + 1
  const column = (lines[line - 1]?.indexOf('new Error') ?? 0) + 1
  expect(line).toBeLessThan(6)
  expect(sourceLine(sourceMapText, line, column)).toBe(6)
})
