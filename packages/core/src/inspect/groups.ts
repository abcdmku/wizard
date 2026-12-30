/** Group by path value, including after a JSON round trip. Both renderers share this pass. */
import type { Manifest, ManifestEdge, ManifestStep } from './types'

export interface Group {
  readonly nodes: Map<string, ManifestStep>
  readonly edges: ManifestEdge[]
  owner?: ManifestStep
}

export function groupByPath(graph: Manifest): Map<string, Group> {
  const groups = new Map<string, Group>()
  const groupOf = (path: readonly string[]): Group => {
    const key = JSON.stringify(path)
    let group = groups.get(key)
    if (!group) {
      group = { nodes: new Map(), edges: [] }
      groups.set(key, group)
    }
    return group
  }
  for (const node of graph.nodes) {
    groupOf(node.path).nodes.set(node.id, node)
    if (node.child) groupOf([...node.path, node.id]).owner = node
  }
  for (const edge of graph.edges) groupOf(edge.path).edges.push(edge)
  return groups
}
