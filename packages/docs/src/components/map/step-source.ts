/** Find the lines that define a step, so the map and the editor can point at each other. */
import type { Manifest } from '@openwizard/core/inspect'
import { stopKey } from './run-stops'

interface SourceFile {
  readonly name: string
  readonly content: string
}

export interface StepSource {
  /** The `stopKey` of the step on the map. */
  readonly key: string
  readonly file: string
  readonly firstLine: number
  readonly lastLine: number
}

const CLOSE: Readonly<Record<string, string>> = { '(': ')', '[': ']', '{': '}' }

/** The index after a string, a template or a comment that starts at `at`, or `at` if none does. */
function skipText(source: string, at: number): number {
  const quote = source[at]
  if (quote === '/' && (source[at + 1] === '/' || source[at + 1] === '*')) {
    const end = source[at + 1] === '/' ? '\n' : '*/'
    const found = source.indexOf(end, at + 2)
    return found < 0 ? source.length : found + end.length
  }
  if (quote !== "'" && quote !== '"' && quote !== '`') return at
  let index = at + 1
  while (index < source.length && source[index] !== quote) {
    if (source[index] === '\\') index += 2
    else if (quote === '`' && source.startsWith('${', index)) index = closeOf(source, index + 1)
    else index += 1
  }
  return index + 1
}

/** The index after the bracket that closes the one at `open`. */
function closeOf(source: string, open: number): number {
  const close = CLOSE[source[open] ?? '']
  let index = open + 1
  while (index < source.length) {
    const next = skipText(source, index)
    if (next !== index) index = next
    else if (source[index] === close) return index + 1
    else if (CLOSE[source[index] ?? '']) index = closeOf(source, index)
    else index += 1
  }
  return source.length
}

interface Range {
  readonly start: number
  readonly end: number
}

function callsOf(source: string, pattern: RegExp, within: Range): Range[] {
  const calls: Range[] = []
  for (const match of source.slice(within.start, within.end).matchAll(pattern)) {
    const start = within.start + match.index
    calls.push({ start, end: closeOf(source, start + match[0].length - 1) })
  }
  return calls
}

const literal = (text: string) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')

/** The first `defineWizard` call in the file whose options carry this name. */
function definitionOf(source: string, name: string): Range | undefined {
  const named = new RegExp(`\\bname\\s*:\\s*['"\`]${literal(name)}['"\`]`)
  return callsOf(source, /\bdefineWizard\s*\(/g, { start: 0, end: source.length }).find(
    ({ start, end }) => named.test(source.slice(start, end)),
  )
}

const lineOf = (source: string, index: number) => source.slice(0, index).split('\n').length

/**
 * Where each step of the map is written. A step built by a helper function has no entry. An excerpt
 * without its `defineWizard` call is searched as a whole.
 */
export function findStepSources(
  files: readonly SourceFile[],
  graph: Manifest,
): readonly StepSource[] {
  const names = new Map([[JSON.stringify([]), graph.name]])
  for (const node of graph.nodes)
    if (node.child) names.set(JSON.stringify([...node.path, node.id]), node.child.name)
  return graph.nodes.flatMap((node) => {
    const name = names.get(JSON.stringify(node.path)) ?? ''
    const declaration = new RegExp(
      `(?<![\\w$.])['"]?${literal(node.id)}['"]?\\s*[:=]\\s*(?:step|view|child)\\s*\\(`,
      'g',
    )
    const definitions = files.map(({ content }) => definitionOf(content, name))
    const isExcerpt = definitions.every((definition) => definition === undefined)
    for (const [index, file] of files.entries()) {
      const whole = { start: 0, end: file.content.length }
      const definition = isExcerpt ? whole : definitions[index]
      const call = definition && callsOf(file.content, declaration, definition)[0]
      if (call)
        return [
          {
            key: stopKey(node.path, node.id),
            file: file.name,
            firstLine: lineOf(file.content, call.start),
            lastLine: lineOf(file.content, call.end - 1),
          },
        ]
    }
    return []
  })
}
