/**
 * The pane on the right. Its header, result, buttons and footer have fixed places, so choosing
 * another case or waiting for a result moves nothing.
 */
import type { Route, Run } from '../types'
import { address, go } from './address'
import { type FlowInfo, fixtureOf, placeOf } from './catalog'
import { copyButton, copyIcon } from './clipboard'
import type { Reach } from './coverage'
import { createLog, createOutcomes, differenceList, gapList, sentList } from './detail-body'
import { stepCard } from './detail-step'
import { duration, h, mark, plural, setLine, setText } from './dom'
import type { Player } from './player'
import { reportOf } from './report'
import { isSettled, outcomeOf, tally } from './results'
import { run } from './runner'
import type { Scene } from './scene'

const REPEATS = 25

type Tab = 'steps' | 'sent' | 'log'

interface Words {
  readonly chip: string
  readonly phase: string
  readonly note: string
  readonly title: string
  readonly result: string
  readonly isError?: boolean
}

function wordsOfRun(info: FlowInfo, item: Run): Words {
  const outcome = outcomeOf(item)
  const note = `Case ${info.runs.indexOf(item) + 1} of ${info.runs.length}`
  const base = { title: item.title, note }
  if (!outcome) return { ...base, chip: 'Not run', phase: 'idle', result: 'Not run yet.' }
  const { state, text, tries, ms } = outcome
  const count = tries && `${tries.passed + tries.failed} of ${tries.total} runs`
  if (!isSettled(outcome))
    return {
      ...base,
      chip: state === 'queued' ? 'Queued' : 'Running',
      phase: 'running',
      result: count ? `${count} so far.` : '',
    }
  const flaky =
    tries?.failed && tries.passed
      ? `Flaky. It passed ${plural(tries.passed, 'time')}, then failed:\n`
      : ''
  const steady = tries && !tries.failed ? `Passed ${tries.total} times in a row.\n` : ''
  return {
    ...base,
    note: `${note}, ${duration(ms)}`,
    chip: state === 'failed' ? (flaky ? 'Flaky' : 'Failed') : 'Passed',
    phase: state === 'failed' ? 'failed' : 'done',
    result: flaky + steady + text,
    isError: state === 'failed',
  }
}

function wordsOfRoute(info: FlowInfo, route: Route): Words {
  const index = info.routes.indexOf(route)
  return {
    chip: 'Route',
    phase: 'idle',
    note: 'No code runs for a route',
    title: `Route ${index + 1} of ${info.routes.length}`,
    result: 'One way through that the definition allows. A hook may never choose it.',
  }
}

function wordsOfFlow(info: FlowInfo, reach: Reach): Words {
  const count = tally(info.runs)
  if (address().list === 'routes') {
    const { total, missing } = info.flow.coverage
    const all = missing.length
      ? `No route takes ${missing.join(', ')}.`
      : total
        ? `Together they take every one of the ${plural(total, 'declared choice')}.`
        : 'Nothing on this map is optional.'
    return {
      chip: 'Routes',
      phase: 'idle',
      note: '',
      title: plural(info.routes.length, 'route'),
      result: ['Choose an outcome on the map to narrow the list.', all, ...info.flow.notes].join(
        ' ',
      ),
    }
  }
  const settled = count.passed + count.failed
  return {
    chip: count.failed ? 'Failed' : count.busy ? 'Running' : settled ? 'Passed' : 'Not run',
    phase: count.failed ? 'failed' : count.busy ? 'running' : settled ? 'done' : 'idle',
    note: `${settled} of ${count.total} finished`,
    title: count.failed
      ? `${count.failed} of ${count.total} failed`
      : settled === count.total && settled
        ? `All ${count.total} passed`
        : plural(count.total, 'case'),
    result: reach.isEmpty
      ? 'Choose a case to run it and see the path it takes.'
      : `The map shows how many cases reached each step. Coverage is ${reach.percent}%.`,
  }
}

export function createDetail(info: FlowInfo, player: Player) {
  const { slug, source } = info.flow
  const select = (step: string) => go({ step })
  const chip = h('span', { class: 'chip' })
  const note = h('span', { class: 'detail-note' })
  const title = h('h2', {})
  const result = h('div', { class: 'detail-result', role: 'status', tabindex: 0 })
  const actions = h('div', { class: 'detail-actions' })
  const tabs = h('div', { class: 'tabs', role: 'group', 'aria-label': 'Details' })
  const body = h('div', { class: 'detail-body' })
  const file = h('code', {})
  const element = h(
    'aside',
    { class: 'pane detail', 'aria-label': 'Selection' },
    h('div', { class: 'detail-head' }, h('div', { class: 'detail-top' }, chip, note), title),
    result,
    actions,
    tabs,
    body,
    h(
      'div',
      { class: 'detail-file' },
      file,
      copyIcon('Copy path', () => file.textContent ?? ''),
    ),
  )
  const outcomes = createOutcomes(info, select)
  const log = createLog(player)
  let tab: Tab = 'steps'
  let scene: Scene | undefined

  const button = (label: string, click: () => void) =>
    h('button', { type: 'button', class: 'button button-line', click }, label)

  const actionsFor = ({ item, other }: Scene): HTMLElement[] => {
    if (item && other)
      return [
        button('Swap', () => go({ item: placeOf(other), other: placeOf(item) })),
        button('Stop comparing', () => go({ other: '' })),
      ]
    if (item?.kind === 'run')
      return [
        button('Run again', () => run([item])),
        button(`Repeat ${REPEATS} times`, () => run([item], REPEATS)),
        copyButton('Copy report', () => reportOf(item)),
      ]
    if (item) {
      const move = (offset: number) => {
        const { routes } = info
        const next = routes[(routes.indexOf(item) + offset + routes.length) % routes.length]
        if (next) go({ item: placeOf(next) })
      }
      return [button('Previous route', () => move(-1)), button('Next route', () => move(1))]
    }
    return [
      h(
        'a',
        { class: 'button button-line', href: `../../docs/flows/${slug}.md` },
        'Open the guide',
      ),
      h('a', { class: 'button button-line', href: `../../${source}` }, 'Open the source'),
    ]
  }

  let shownActions = ''
  const showActions = (next: Scene) => {
    const key = `${next.item?.id} ${next.other?.id}`
    if (key !== shownActions) {
      shownActions = key
      actions.replaceChildren(...actionsFor(next))
    }
    if (next.item?.kind !== 'run' || next.other) return
    const outcome = outcomeOf(next.item)
    const isBusy = outcome !== undefined && !isSettled(outcome)
    for (const action of actions.querySelectorAll('button')) action.disabled = isBusy
  }

  const tabNames = ({ item, other }: Scene): [Tab, string][] => {
    if (address().step) return [['steps', 'Step']]
    if (item && other) return [['steps', 'Differences']]
    if (item?.kind === 'run')
      return [
        ['steps', 'Steps'],
        ['sent', 'Sent'],
        ['log', 'Log'],
      ]
    return [['steps', item ? 'Steps' : 'Not reached']]
  }

  let shownTabs = ''
  const showTabs = (next: Scene) => {
    const names = tabNames(next)
    if (!names.some(([name]) => name === tab)) tab = 'steps'
    const key = names.join()
    if (key !== shownTabs) {
      shownTabs = key
      tabs.replaceChildren(
        ...names.map(([name, label]) =>
          h('button', { type: 'button', 'data-tab': name, click: () => openTab(name) }, label),
        ),
      )
    }
    for (const item of tabs.children)
      mark(item, 'aria-pressed', String(item.getAttribute('data-tab') === tab))
  }
  const openTab = (name: Tab) => {
    tab = name
    if (scene) update(scene)
  }

  const show = (content: HTMLElement) => {
    if (body.firstElementChild !== content || body.childElementCount !== 1)
      body.replaceChildren(content)
  }

  let shownGaps = ''
  const showBody = ({ item, other, path, otherPath, differences, reach }: Scene) => {
    const { step } = address()
    if (step) return show(stepCard({ info, step, path, hasValues: item?.kind === 'run', select }))
    if (item && other && path && otherPath)
      return show(differenceList(info, differences, [path, otherPath], select))
    if (item?.kind === 'run' && tab === 'sent') return show(sentList(player.moments))
    if (item?.kind === 'run' && tab === 'log') {
      show(log.element)
      return log.update()
    }
    if (item) {
      show(outcomes.element)
      return outcomes.update(path)
    }
    const key = JSON.stringify([reach.isEmpty, reach.missedSteps, reach.missedChoices])
    if (key === shownGaps && body.firstElementChild?.hasAttribute('data-gaps')) return
    shownGaps = key
    const gaps = gapList(info, reach, select)
    gaps.dataset.gaps = ''
    show(gaps)
  }

  const wordsOf = ({ item, other, differences, reach }: Scene): Words => {
    if (item && other) {
      const paths = differences.filter(({ kind }) => kind === 'path').length
      const values = differences.length - paths
      return {
        chip: 'Compare',
        phase: 'idle',
        note: '',
        title: paths
          ? `${plural(paths, 'step')} differ`.replace('step differ', 'step differs')
          : 'The same path',
        result: [
          `A  ${titleOf(item)}`,
          `B  ${titleOf(other)}`,
          values ? `${plural(values, 'more step')} returned another value.` : '',
        ].join('\n'),
      }
    }
    if (item?.kind === 'run') return wordsOfRun(info, item)
    return item ? wordsOfRoute(info, item) : wordsOfFlow(info, reach)
  }
  const titleOf = (item: Run | Route) =>
    item.kind === 'run' ? item.title : `Route ${info.routes.indexOf(item) + 1}`

  let place = ''
  function update(next: Scene) {
    scene = next
    const words = wordsOf(next)
    setText(chip, words.chip)
    mark(chip, 'data-phase', words.phase)
    setText(note, words.note)
    setLine(title, words.title)
    setText(result, words.result)
    mark(result, 'data-error', words.isError)
    showActions(next)
    showTabs(next)
    showBody(next)
    const { item, step } = address()
    if (place !== `${item} ${step}`) {
      place = `${item} ${step}`
      body.scrollTop = 0
      result.scrollTop = 0
    }
    setLine(file, next.item?.kind === 'run' ? fixtureOf(next.item) : source)
  }
  return { element, update }
}
