/**
 * `toMarkdown(graph)` — render a manifest (from `inspect(wizard)`) as one Markdown page: a picture,
 * how to call the wizard, the inputs it takes, its warnings and a fold with every other fact. Pure
 * text, so the page can be committed and compared.
 *
 * @packageDocumentation
 */

import { type Group, groupByPath } from './groups'
import { sentence, stepNotes } from './map-notes'
import { describeSchema, type Field, fieldsOf } from './markdown-schema'
import { stepTable } from './markdown-steps'
import { code, prose, table } from './markdown-text'
import { renderMermaid, title } from './mermaid'
import { duration } from './mermaid-syntax'
import type { Manifest, ManifestStep } from './types'

/** The wizard a group of steps belongs to: the root manifest, or the header of a child. */
type Header = NonNullable<ManifestStep['child']>

interface Section extends Group {
  readonly header: Header
}

/**
 * Render a manifest as a Markdown page: a picture, how to call the wizard, its forms and events,
 * its warnings, and a fold with the facts of every step. Rendering is deterministic and never
 * calls hooks.
 *
 * The picture is a Mermaid diagram. Pass `image`, the path of a file written from `toSVG`, to show
 * that instead.
 * @public
 */
export function toMarkdown(graph: Manifest, options: { readonly image?: string } = {}): string {
  const groups = groupByPath(graph)
  const sections: Section[] = []
  for (const group of groups.values())
    sections.push({ ...group, header: group.owner?.child ?? graph })
  const picture =
    options.image === undefined
      ? ['```mermaid', renderMermaid(graph.name, groups), '```', '', ...purposeTable(graph)]
      : [`![Map of ${prose(graph.name)}](${options.image})`]
  return [
    `# ${prose(graph.name)}`,
    '',
    ...(graph.description ? [prose(graph.description), ''] : []),
    ...picture,
    '',
    '## How to call it',
    '',
    'Pass context to `wizard.create`, then `await run.start()`.',
    '',
    ...contextTable(graph),
    ...formTable(sections),
    ...eventTable(sections),
    ...warningList(graph),
    '<details>',
    '<summary>Steps, data and policies</summary>',
    '',
    ...sections.flatMap((section) => details(section, graph)),
    '</details>',
  ].join('\n')
}

const stepName = (node: ManifestStep) => code([...node.path, node.id].join(' / '))

/** Mermaid boxes hold a title only, so the notes and purpose of each step follow in a table. */
function purposeTable(graph: Manifest): string[] {
  const rows = graph.nodes.map((node) => {
    const notes = prose(sentence(stepNotes(node)))
    const about = node.description ?? (node.label || !notes ? title(node) : '')
    return [stepName(node), [notes, prose(about)].filter(Boolean).join('. ')]
  })
  return table(['Step', 'What happens'], rows)
}

const fieldRow = ({ name, type, required, description }: Field) => [
  name && code(required ? name : `${name}?`),
  code(type),
  description,
]

function contextTable({ schemas }: Header, heading = '### Context'): string[] {
  const fields = schemas?.context ? fieldsOf(schemas.context) : []
  if (!fields.length) return []
  return [heading, '', ...table(['Field', 'Type', 'Description'], fields.map(fieldRow)), '']
}

function formTable(sections: readonly Section[]): string[] {
  const rows = sections
    .flatMap(({ nodes }) => [...nodes.values()])
    .filter((node) => node.kind === 'view')
    .flatMap((node) =>
      fieldsOf(node.input ?? {}).map((field) => [stepName(node), ...fieldRow(field)]),
    )
  if (!rows.length) return []
  return [
    '### Forms',
    '',
    'Check `ok` after `await run.setInput(step, draft)` and `await run.next()`.',
    '',
    ...table(['Form', 'Field', 'Type', 'Description'], rows),
    '',
  ]
}

function eventTable(sections: readonly Section[]): string[] {
  const rows = sections.flatMap(({ header, nodes }) => {
    const receivers = new Map<string, Set<string>>()
    const add = (hook: string, name: string) => {
      const event = /^(?:waitFor|on):(.*)$/s.exec(hook)?.[1]
      if (event === undefined) return
      const names = receivers.get(event) ?? new Set()
      receivers.set(event, names.add(name))
    }
    for (const node of nodes.values()) for (const hook of node.hooks) add(hook, stepName(node))
    const everyStep = nodes.size > 1
    return Object.entries(header.schemas?.events ?? {}).map(([event, schema]) => {
      const steps = [...(receivers.get(event) ?? [])]
      const names = everyStep && steps.length === nodes.size ? ['every step'] : steps
      if (header.hooks?.includes(`on:${event}`)) names.push('the wizard')
      return [code(event), names.join(', '), schema ? code(describeSchema(schema)) : '']
    })
  })
  if (!rows.length) return []
  return [
    '### Events',
    '',
    'Check `ok` after `await run.send(event, payload)`.',
    '',
    ...table(['Event', 'Goes to', 'Payload'], rows),
    '',
  ]
}

/** A loop is often intended, so loops are counted here and listed in the fold. */
function warningList({ warnings }: Manifest): string[] {
  const loops = warnings.filter((warning) => warning.code === 'NAV_CYCLE').length
  const lines = warnings
    .filter((warning) => warning.code !== 'NAV_CYCLE')
    .map(({ code: kind, path, step, message }) => {
      const parts = step === undefined ? path : [...path, step]
      const place = parts.length ? ` at ${code(parts.join(' / '))}` : ''
      return `- ${code(kind)}${place}: ${prose(message)}`
    })
  if (loops)
    lines.push(
      `- ${code('NAV_CYCLE')}: ${loops} ${loops === 1 ? 'loop needs' : 'loops need'} a condition or an event that ends ${loops === 1 ? 'it' : 'them'}.`,
    )
  return lines.length ? ['## Warnings', '', ...lines, ''] : []
}

function details(section: Section, graph: Manifest): string[] {
  const { owner, header, nodes } = section
  const lines = owner ? [`### Child ${code(header.name)} at ${stepName(owner)}`, ''] : []
  if (owner && header.description) lines.push(prose(header.description), '')
  lines.push(
    `- Version ${header.version}${owner ? '' : `, fingerprint ${code(graph.fingerprint)}`}`,
  )
  lines.push(`- Result: ${resultText(section)}`)
  lines.push(...policyLines(header), '')
  if (owner) lines.push(...contextTable(header, '**Context**'))
  lines.push(...stepTable(section), '')
  for (const node of nodes.values()) lines.push(...outputTable(node))
  const path = owner ? [...owner.path, owner.id] : []
  const loops = graph.warnings.filter(
    (warning) => warning.code === 'NAV_CYCLE' && warning.path.join('/') === path.join('/'),
  )
  if (loops.length) lines.push('**Loops**', '')
  for (const { message } of loops)
    lines.push(`- ${code(message.replace(/^navigation cycle: | \(allowed;.*$/gs, ''))}`)
  if (loops.length) lines.push('')
  return lines
}

function resultText({ header, nodes }: Section): string {
  if (header.hooks?.includes('output')) return 'the `output` hook'
  const ends = [...nodes.values()].filter((node) => node.completes).map((node) => code(node.id))
  if (!ends.length) return 'none, because no step ends the run'
  return ends.length === 1 ? `the output of ${ends[0]}` : `the last of ${ends.join(', ')} to finish`
}

function policyLines({ policies, hooks, schemas }: Header): string[] {
  const lines: string[] = []
  if (policies) {
    const { autoRun, onFailure, concurrency, unmatchedEvents } = policies
    lines.push(
      `- Policies: \`autoRun\` ${autoRun}, \`concurrency\` ${concurrency ?? 'unlimited'}, \`onFailure\` ${onFailure}`,
    )
    if (Object.keys(schemas?.events ?? {}).length)
      lines.push(
        `- Early events: ${unmatchedEvents.buffer ? `kept for ${duration(unmatchedEvents.ttlMs)}` : 'dropped'}`,
      )
  }
  if (hooks?.length) lines.push(`- Wizard hooks: ${hooks.map(code).join(', ')}`)
  return lines
}

/** The output of a form is its input, so only a step that changes the shape gets a table. */
function outputTable(node: ManifestStep): string[] {
  if (!node.output) return []
  const rows = fieldsOf(node.output).map(fieldRow)
  if (node.input && String(rows) === String(fieldsOf(node.input).map(fieldRow))) return []
  return [
    `**Output of ${code(node.id)}**`,
    '',
    ...table(['Field', 'Type', 'Description'], rows),
    '',
  ]
}
