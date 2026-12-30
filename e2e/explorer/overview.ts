/** Every workflow at once: run the suite, see what failed, open it. */
import type { Run } from '../types'
import { formatAddress, HOME } from './address'
import { allRuns, flowOf, flows, placeOf } from './catalog'
import { reachOf } from './coverage'
import { duration, h, isTyping, mark, percent, plural, setLine, setText } from './dom'
import { type Status, statusIcon } from './icons'
import { onResults, outcomeOf, type Tally, tally } from './results'
import { isBusy, lastSession, run, stop } from './runner'
import { createFailures, createGaps } from './side'
import { createTable } from './table'
import type { View } from './workflow'

const PANES = ['Workflows', 'Failures', 'Not reached'] as const

function createFact(label: string, status?: Status) {
  const icon = status && statusIcon()
  const value = h('strong', {})
  const element = h('div', { class: 'fact' }, h('dt', {}, label), h('dd', {}, icon?.element, value))
  const set = (text: string, isOn = false) => {
    setText(value, text)
    icon?.set(isOn && status ? status : 'idle')
  }
  return { element, set }
}

const elapsed = () => {
  const session = lastSession()
  return session ? (session.endedAt ?? performance.now()) - session.startedAt : 0
}

function sentenceOf(count: Tally, failed: Run | undefined): string {
  const session = lastSession()
  if (isBusy()) {
    const latest = session?.latest
    const where = latest ? `${flowOf(latest).flow.slug}: ${latest.title}` : 'Loading the workflows'
    return failed ? '' : where
  }
  if (failed) return ''
  if (session?.stoppedBy === 'reader') return `Stopped. ${plural(count.idle, 'case')} did not run.`
  if (count.passed === count.total) return `All ${count.total} cases passed.`
  if (count.passed) return `${count.passed} of ${count.total} cases passed. The others did not run.`
  return `${plural(count.total, 'case')} run the real workflows in this tab, with local services.`
}

function createSummary() {
  const passed = createFact('Passed', 'done')
  const failed = createFact('Failed', 'failed')
  const idle = createFact('Not run')
  const time = createFact('Duration')
  const coverage = createFact('Coverage')
  const text = h('span', {})
  const link = h('a', {})
  const progress = h('div', { class: 'progress', 'aria-hidden': 'true' }, h('i'), h('i'))
  const again = h(
    'button',
    {
      type: 'button',
      class: 'button button-line',
      click: () => run(allRuns.filter((item) => outcomeOf(item)?.state === 'failed')),
    },
    'Rerun failed',
  )
  const all = h('button', {
    type: 'button',
    class: 'button run-all',
    click: () => (isBusy() ? stop() : run(allRuns)),
  })
  const element = h(
    'section',
    { class: 'pane summary', 'aria-label': 'Summary' },
    h('dl', {}, ...[passed, failed, idle, time, coverage].map((fact) => fact.element)),
    h('p', { class: 'summary-text', role: 'status' }, text, link),
    h('div', { class: 'summary-actions' }, again, all),
    progress,
  )
  const update = () => {
    const count = tally(allRuns)
    const reach = flows.map(reachOf)
    const total = reach.reduce((sum, one) => sum + one.total, 0)
    const covered = reach.reduce((sum, one) => sum + (one.isEmpty ? 0 : one.covered), 0)
    passed.set(String(count.passed), count.passed > 0)
    failed.set(String(count.failed), count.failed > 0)
    idle.set(String(count.idle + count.busy))
    time.set(duration(elapsed()))
    coverage.set(`${percent(covered, total)}%`)
    mark(failed.element, 'data-alert', count.failed > 0)
    const failure = allRuns.find((item) => outcomeOf(item)?.state === 'failed')
    setLine(text, sentenceOf(count, failure))
    link.hidden = !failure
    if (!failure) setLine(link, '')
    else {
      const { slug } = flowOf(failure).flow
      const more = count.failed > 1 ? ` and ${count.failed - 1} more` : ''
      setLine(link, `${slug}: ${failure.title}${more} failed`)
      link.href = formatAddress({ ...HOME, slug, item: placeOf(failure) })
    }
    progress.style.setProperty('--passed', `${(count.passed / count.total) * 100}%`)
    progress.style.setProperty('--failed', `${(count.failed / count.total) * 100}%`)
    again.disabled = !count.failed || isBusy()
    setText(all, isBusy() ? 'Stop' : 'Run all')
  }
  return { element, update }
}

export function createOverview(): View {
  const summary = createSummary()
  const table = createTable()
  const failures = createFailures()
  const gaps = createGaps()
  const names = h(
    'nav',
    { class: 'pane-names pane-names-top', 'aria-label': 'Panes' },
    ...PANES.map((name) =>
      h(
        'button',
        { type: 'button', 'data-name': name, click: () => showPane(name) },
        h('span', {}, name),
        name === 'Failures' && h('span', { class: 'count' }),
      ),
    ),
  )
  const element = h(
    'main',
    { class: 'overview' },
    summary.element,
    names,
    h(
      'div',
      { class: 'overview-panes' },
      table.element,
      h('div', { class: 'side' }, failures.element, gaps.element),
    ),
  )
  /** Only a narrow screen has to choose. */
  const showPane = (name: (typeof PANES)[number]) => {
    element.dataset.pane = name
    for (const button of names.children)
      mark(button, 'aria-pressed', String(button.getAttribute('data-name') === name))
  }
  showPane('Workflows')

  const update = () => {
    summary.update()
    table.update()
    gaps.update()
    const badge = names.querySelector('.count')
    const { failed } = tally(allRuns)
    if (badge) {
      setText(badge, String(failed))
      mark(badge, 'data-alert', failed > 0)
    }
  }
  failures.update(allRuns)
  const stopResults = onResults((changed) => {
    table.updateRows(new Set([...changed].map(flowOf)))
    failures.update(changed)
    update()
  })
  const onKey = (event: KeyboardEvent) => {
    if (event.key !== '/' || isTyping(event) || document.querySelector('dialog[open]')) return
    event.preventDefault()
    table.focus()
  }
  document.addEventListener('keydown', onKey)
  return {
    element,
    update,
    close() {
      stopResults()
      document.removeEventListener('keydown', onKey)
    },
  }
}
