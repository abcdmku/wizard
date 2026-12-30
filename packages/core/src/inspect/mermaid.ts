/**
 * `toMermaid(graph)` — render a manifest (from `inspect(wizard)`) as a Mermaid `flowchart TD`
 * with the wizard name as its accessible title. Paste it into any Mermaid renderer.
 *
 * @packageDocumentation
 */

import { type Group, groupByPath } from './groups'
import { stepNotes } from './map-notes'
import { duration, identifiers, quote } from './mermaid-syntax'
import type { Manifest, ManifestStep } from './types'

/**
 * Draw a Mermaid flowchart from `inspect(wizard)`, for a Markdown host that shows no images.
 * A blue step starts the run and a black one can be its result. Solid arrows show progression and
 * dependencies, dashed arrows show choices, recovery and child calls. A shared event loop lists its
 * targets once. `toSVG` draws the same wizard as a map with a label beside every step.
 * @public
 */
export function toMermaid(graph: Manifest): string {
  return renderMermaid(graph.name, groupByPath(graph))
}

// GitHub shows the same diagram on white and on near-black, so lines use a grey that reads on both.
const LINE = '#a1a1aa'
const styles = `  classDef default fill:#fff,stroke:${LINE},color:#18181b,rx:8px,ry:8px,font-weight:500
  classDef entry fill:#fff,stroke:#18181b,color:#18181b
  classDef finish fill:#27272a,stroke:#27272a,color:#fff
  linkStyle default stroke:${LINE},stroke-width:1.5px`

export function renderMermaid(name: string, groups: ReadonlyMap<string, Group>): string {
  const id = identifiers()
  const lines = [
    '---',
    'config:',
    '  theme: base',
    `  themeVariables: {fontFamily: "Geist, system-ui, sans-serif", fontSize: 14px, lineColor: "${LINE}", edgeLabelBackground: "#ffffff"}`,
    '  flowchart: {curve: monotoneY, nodeSpacing: 32, rankSpacing: 44, padding: 16}',
    '---',
    'flowchart TD',
    '  accTitle: ' + name.replace(/[\r\n]/g, ' '),
  ]
  const render = (path: readonly string[], indent: string): void => {
    const group = groups.get(JSON.stringify(path))
    if (!group) return
    const add = (line: string) => lines.push(indent + line)
    const nodes = Array.from(group.nodes.values())
    const starts = new Set(
      group.edges.filter((edge) => edge.kind === 'start').map((edge) => edge.to),
    )
    const links = connections(group)
    // Reserve authored ids first. A real step can be called "$start".
    const names = new Map(nodes.map((node) => [node.id, id([...path, node.id])]))

    // A complete routing matrix between identical waits is a single event loop.
    // Count unique pairs so duplicate edges cannot disguise a missing route.
    const entry = nodes.find((node) => starts.has(node.id))
    if (
      entry?.waitsFor &&
      starts.size === 1 &&
      nodes.length >= 4 &&
      links.size === nodes.length ** 2 &&
      group.edges.every((edge) => edge.kind === 'start' || edge.kind === 'route') &&
      nodes.every(
        (node) =>
          stepNotes(node).length === 1 &&
          JSON.stringify(node.waitsFor) === JSON.stringify(entry.waitsFor),
      )
    ) {
      const start = names.get(entry.id)
      const wait = id([...path, '$wait'])
      const next = id([...path, '$next'])
      add(`${start}(${quote('Start at ' + title(entry))}):::entry`)
      add(`${wait}(${quote('Wait for an event', ...entry.waitsFor)})`)
      add(`${next}(${quote('Any step, including the current one', ...nodes.map(title))})`)
      add(`${start} --> ${wait}`)
      add(`${wait} -.-> ${next}`)
      add(`${next} --> ${wait}`)
      return
    }
    for (const node of nodes) {
      const role = starts.has(node.id) ? ':::entry' : node.completes ? ':::finish' : ''
      add(`${names.get(node.id)}(${quote(title(node))})${role}`)
    }
    for (const { from, to, arrow } of links.values()) {
      add(`${names.get(from)} ${arrow} ${names.get(to)}`)
    }
    for (const node of nodes) {
      const childPath = [...path, node.id]
      if (node.dynamicNext && !node.targets) {
        const q = id([...childPath, '$next'])
        add(`${names.get(node.id)} -.-> ${q}("Runtime choice")`)
      }
      if (node.kind !== 'child' || !groups.get(JSON.stringify(childPath))?.nodes.size) continue
      const sg = id([...childPath, '$child'])
      add(`subgraph ${sg} [${quote(node.child?.name ?? node.id)}]`)
      render(childPath, `${indent}  `)
      add('end')
      add(`style ${sg} fill:#f4f4f5,stroke:#e4e4e7,color:#18181b,rx:10px,ry:10px`)
      add(`${names.get(node.id)} -.->|"child"| ${sg}`)
    }
  }
  render([], '  ')
  lines.push(styles)
  return lines.join('\n')
}

export function title(node: ManifestStep): string {
  return (
    node.label ??
    node.id
      .replace(/([a-z0-9])([A-Z])(?=[a-z])/g, (_, a, b) => a + ' ' + b.toLowerCase())
      .replace(/^[a-z]/, (c) => c.toUpperCase())
  )
}

/** Label exceptional paths only. The step table of `toMarkdown` records the full contract. */
function connections(group: Group) {
  const pairs = new Map<string, { from: string; to: string; arrow: string }>()
  for (const { from, to, kind } of group.edges) {
    if (from === null) continue
    const recovery = kind === 'timeout' || kind === 'fallback'
    const key = JSON.stringify([from, to, recovery && kind])
    if (!recovery && kind !== 'route' && pairs.has(key)) continue
    let arrow = kind === 'route' ? '-.->' : '-->'
    if (recovery) {
      const ms = group.nodes.get(from)?.timeout
      const label = kind === 'timeout' && ms !== undefined ? `timeout ${duration(ms)}` : kind
      arrow = `-.->|${quote(label)}|`
    }
    pairs.set(key, { from, to, arrow })
  }
  return pairs
}
