/** A result as Markdown, ready for an issue. */
import type { Moment, Sent } from '../recorder'
import type { Run } from '../types'
import { fixtureOf, flowOf, placeOf } from './catalog'
import { duration } from './dom'
import { pathOfMoments } from './path'
import { type Outcome, outcomeOf } from './results'

export function format(value: unknown): string {
  if (typeof value === 'string') return value
  try {
    return JSON.stringify(value, null, 2) ?? 'undefined'
  } catch {
    return String(value)
  }
}

const logOf = (moments: readonly Moment[]) =>
  moments.map(({ at, text }) => `${at.padEnd(9)} ${text}`).join('\n')

const fence = (text: string, language = '') => ['```' + language, text, '```'].join('\n')
const cell = (text: string) => text.replaceAll('|', '\\|').replace(/\s+/g, ' ')

const sentLine = ({ kind, name, value }: Sent) =>
  `// ${kind}${name ? ` ${name}` : ''}\n${format(value)}`

/** The same words as the page, so a reader of the issue can follow along. */
export function reportOf(item: Run, outcome: Outcome | undefined = outcomeOf(item)): string {
  const info = flowOf(item)
  const { slug } = info.flow
  if (!outcome) return `### ${slug}: ${item.title}\n\nNot run yet.\n`
  const { state, text, ms, moments, tries } = outcome
  const { stops } = pathOfMoments(info, moments)
  const sent = moments.flatMap((moment) => moment.sent ?? [])
  const flaky = tries?.failed && tries.passed ? ` It passed ${tries.passed} times before.` : ''
  return [
    `### ${slug}: ${item.title}`,
    `${state === 'failed' ? 'Failed' : 'Passed'} after ${duration(ms)}.${flaky}`,
    fence(text),
    `- Case: \`${fixtureOf(item)}\``,
    `- Workflow: \`${info.flow.source}\``,
    `- Open: \`pnpm flows:ui\`, then add \`#${slug}/${placeOf(item)}\` to the address`,
    '',
    '| Step | Outcome |',
    '| --- | --- |',
    ...[...stops].map(
      ([key, stop]) => `| ${cell(info.titles.get(key) ?? key)} | ${cell(stop.text)} |`,
    ),
    '',
    ...(sent.length
      ? [
          '<details><summary>What was sent</summary>',
          '',
          fence(sent.map(sentLine).join('\n\n'), 'js'),
          '',
          '</details>',
          '',
        ]
      : []),
    '<details><summary>Event log</summary>',
    '',
    fence(logOf(moments)),
    '',
    '</details>',
    '',
  ]
    .join('\n')
    .replace(/\n(### |```\n|- Case)/, '\n\n$1')
}
