/** The lists that fill the detail pane. Each one keeps its rows while their state changes. */
import type { Moment } from '../recorder'
import type { FlowInfo } from './catalog'
import type { Reach } from './coverage'
import { valueBlock } from './detail-step'
import { capital, h, mark, plural, setLine } from './dom'
import { statusIcon } from './icons'
import type { Path } from './path'
import type { Player } from './player'

/** Each step of a workflow and what became of it. */
export function createOutcomes(info: FlowInfo, select: (step: string) => void) {
  const rows = [...info.steps.keys()].map((key) => {
    const icon = statusIcon()
    const text = h('span', { class: 'outcome-text' })
    const button = h(
      'button',
      { type: 'button', class: 'outcome', click: () => select(key) },
      icon.element,
      h('strong', {}, info.titles.get(key)),
      text,
    )
    return { key, icon, text, button }
  })
  const element = h(
    'ol',
    { class: 'outcomes', 'aria-label': 'Outcomes' },
    ...rows.map((row) => h('li', {}, row.button)),
  )
  const update = (path: Path | undefined) => {
    for (const { key, icon, text, button } of rows) {
      const state = path?.stops.get(key)
      icon.set(state?.kind ?? 'idle')
      mark(button, 'data-state', state?.kind ?? 'idle')
      setLine(text, state?.text || (state ? 'Runs' : 'Not reached'))
    }
  }
  return { element, update }
}

export function sentList(moments: readonly Moment[]): HTMLElement {
  const sent = moments.flatMap(({ at, sent }) => (sent ? [{ at, ...sent }] : []))
  if (!sent.length) return h('p', { class: 'empty' }, 'The run ended before anything was sent.')
  return h(
    'div',
    { class: 'sent' },
    ...sent.map(({ at, kind, name, value }) =>
      valueBlock(`${kind}${name ? ` ${name}` : ''} at ${at}`, value),
    ),
  )
}

/** The event log. The line under the replay is marked, and any line can be replayed to. */
export function createLog(player: Player) {
  const element = h('ol', { class: 'log', 'aria-label': 'Event log' })
  let shown: readonly Moment[] = []
  let rows: HTMLButtonElement[] = []
  const update = () => {
    if (player.moments !== shown) {
      shown = player.moments
      rows = shown.map(({ at, text }, i) =>
        h(
          'button',
          { type: 'button', click: () => player.seek(i + 1) },
          h('span', { class: 'log-at' }, at),
          h('span', {}, text),
        ),
      )
      for (const [i, row] of rows.entries())
        mark(row, 'data-fault', / failed|rejected/.test(shown[i]?.text ?? ''))
      element.replaceChildren(...rows.map((row) => h('li', {}, row)))
    }
    for (const [i, row] of rows.entries()) {
      mark(row, 'aria-current', i === player.position - 1)
      mark(row, 'data-ahead', i >= player.position)
    }
    if (player.isPlaying) rows[player.position - 1]?.scrollIntoView({ block: 'nearest' })
  }
  return { element, update }
}

/** `goes to A, goes to B` becomes `goes to A, B`. */
const shorten = (texts: readonly string[]) =>
  texts
    .map((text, i) => {
      const verb = /^(goes to|receives) /.exec(text)?.[0]
      return verb && texts[i - 1]?.startsWith(verb) ? text.slice(verb.length) : text
    })
    .join(', ')

/** Steps and choices that no case reached. */
export function gapList(info: FlowInfo, reach: Reach, select: (step: string) => void): HTMLElement {
  if (reach.isEmpty)
    return h('p', { class: 'empty' }, 'Run the cases to see which steps and choices they miss.')
  const gaps = new Map<string, string[]>(reach.missedSteps.map((step) => [step, ['never runs']]))
  for (const { step, text } of reach.missedChoices)
    gaps.set(step, [...(gaps.get(step) ?? []), text])
  if (!gaps.size)
    return h('p', { class: 'empty' }, 'Together the cases reached every step and every choice.')
  return h(
    'section',
    { class: 'detail-section' },
    h(
      'h3',
      {},
      `No case takes ${[
        reach.missedSteps.length > 0 && plural(reach.missedSteps.length, 'step'),
        reach.missedChoices.length > 0 && plural(reach.missedChoices.length, 'choice'),
      ]
        .filter(Boolean)
        .join(' and ')}`,
    ),
    h(
      'ul',
      { class: 'gap-steps' },
      ...[...gaps].map(([step, texts]) =>
        h(
          'li',
          {},
          h(
            'button',
            { type: 'button', click: () => select(step) },
            h('strong', {}, info.titles.get(step)),
            h('span', {}, capital(shorten(texts))),
          ),
        ),
      ),
    ),
  )
}

export function differenceList(
  info: FlowInfo,
  differences: readonly { step: string; kind: 'path' | 'value' }[],
  [a, b]: readonly [Path, Path],
  select: (step: string) => void,
): HTMLElement {
  if (!differences.length)
    return h('p', { class: 'empty' }, 'Both take the same path and every step returns the same.')
  const textOf = (path: Path, step: string) => {
    const state = path.stops.get(step)
    return state ? state.text || 'Runs' : 'Not reached'
  }
  return h(
    'ol',
    { class: 'differences', 'aria-label': 'Differences' },
    ...differences.map(({ step, kind }) =>
      h(
        'li',
        {},
        h(
          'button',
          { type: 'button', click: () => select(step) },
          h('strong', {}, info.titles.get(step)),
          ...(kind === 'value'
            ? [h('span', {}, 'Returns another value')]
            : [
                h('span', {}, h('b', {}, 'A'), textOf(a, step)),
                h('span', {}, h('b', {}, 'B'), textOf(b, step)),
              ]),
        ),
        ...(kind === 'value'
          ? [
              valueBlock('A output', a.stops.get(step)?.returned?.value),
              valueBlock('B output', b.stops.get(step)?.returned?.value),
            ]
          : []),
      ),
    ),
  )
}
