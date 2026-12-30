/** Beside the table: what failed, and what no case reached. Both have their place from the start. */
import type { Run } from '../types'
import { formatAddress, HOME } from './address'
import { type FlowInfo, flowOf, flows, placeOf } from './catalog'
import { copyIcon } from './clipboard'
import { reachOf } from './coverage'
import { h, mark, plural, setText } from './dom'
import { iconButton, statusIcon } from './icons'
import { reportOf } from './report'
import { isSettled, type Outcome, outcomeOf } from './results'
import { isBusy, lastSession, run } from './runner'

const linkTo = (item: Run) =>
  formatAddress({ ...HOME, slug: flowOf(item).flow.slug, item: placeOf(item) })

function createFailure(item: Run) {
  const icon = statusIcon()
  const error = h('pre', { tabindex: 0 })
  const rerun = iconButton({ name: 'again', label: 'Run again', click: () => run([item]) })
  let failure: Outcome | undefined
  const element = h(
    'li',
    { class: 'failure' },
    h(
      'div',
      { class: 'failure-head' },
      icon.element,
      h('span', {}, flowOf(item).flow.slug),
      copyIcon('Copy report', () => reportOf(item, failure)),
      rerun,
    ),
    h('a', { href: linkTo(item), title: item.title }, item.title),
    error,
  )
  const update = () => {
    const outcome = outcomeOf(item)
    if (outcome?.state === 'failed') failure = outcome
    icon.set(
      outcome?.state === 'failed' ? 'failed' : outcome?.state === 'passed' ? 'done' : 'running',
    )
    mark(element, 'data-state', outcome?.state)
    // The error stays until the reader starts over, so nothing below it moves.
    setText(error, outcome?.state === 'passed' ? 'Passes now' : (failure?.text ?? ''))
    rerun.disabled = !isSettled(outcome)
  }
  return { element, update }
}

export function createFailures() {
  const count = h('span', { class: 'count' })
  const list = h('ul', { class: 'failures', 'aria-label': 'Failed cases' })
  const empty = h('p', { class: 'empty' })
  const element = h(
    'section',
    { class: 'pane side-pane', 'aria-label': 'Failures' },
    h('h2', {}, 'Failures', count),
    h('div', { class: 'side-scroll' }, empty, list),
  )
  const shown = new Map<Run, ReturnType<typeof createFailure>>()
  let startedAt: number | undefined

  const update = (changed: Iterable<Run>) => {
    const session = lastSession()
    // A full run starts a new list. Running a few again updates the entries in place.
    if (session && session.startedAt !== startedAt) {
      startedAt = session.startedAt
      const items = new Set(session.items)
      if ([...shown.keys()].every((item) => items.has(item)) && items.size > shown.size) {
        shown.clear()
        list.replaceChildren()
      }
    }
    for (const item of changed) {
      if (outcomeOf(item)?.state === 'failed' && !shown.has(item)) {
        const failure = createFailure(item)
        shown.set(item, failure)
        list.append(failure.element)
      }
    }
    for (const failure of shown.values()) failure.update()
    const failed = [...shown.keys()].filter((item) => outcomeOf(item)?.state === 'failed').length
    setText(count, String(failed))
    mark(count, 'data-alert', failed > 0)
    empty.hidden = shown.size > 0
    setText(
      empty,
      isBusy()
        ? 'None so far.'
        : session
          ? 'Every case that ran passed.'
          : 'A failed case shows up here with its error.',
    )
  }
  return { element, update }
}

export function createGaps() {
  const count = h('span', { class: 'count' })
  const body = h('div', { class: 'side-scroll' })
  const element = h(
    'section',
    { class: 'pane side-pane', 'aria-label': 'Not reached' },
    h('h2', {}, 'Not reached', count),
    body,
  )
  let shown = ''

  const lineOf = (info: FlowInfo) => {
    const { missedSteps, missedChoices, isEmpty } = reachOf(info)
    if (isEmpty || missedSteps.length + missedChoices.length === 0) return []
    const parts = [
      missedSteps.length > 0 && plural(missedSteps.length, 'step'),
      missedChoices.length > 0 && plural(missedChoices.length, 'choice'),
    ].filter(Boolean)
    return [{ slug: info.flow.slug, text: parts.join(', ') }]
  }

  const update = () => {
    // The list would shrink while cases run, so it waits for the end.
    if (isBusy()) return
    const lines = flows.flatMap(lineOf)
    const next = JSON.stringify([lines, lastSession() !== undefined])
    if (next === shown) return
    shown = next
    setText(count, String(lines.length))
    body.replaceChildren(
      lines.length
        ? h(
            'ul',
            { class: 'gaps' },
            ...lines.map(({ slug, text }) =>
              h(
                'li',
                {},
                h(
                  'a',
                  { href: formatAddress({ ...HOME, slug }) },
                  h('strong', {}, slug),
                  h('span', {}, text),
                ),
              ),
            ),
          )
        : h(
            'p',
            { class: 'empty' },
            lastSession()
              ? 'The cases reached every step and every choice.'
              : 'After a run, this lists the steps and choices that no case took.',
          ),
    )
  }
  return { element, update }
}
