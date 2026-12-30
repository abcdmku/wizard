/** One workflow: its tests on the left, its map in the middle and the details on the right. */
import type { Route, Run } from '../types'
import { address, go } from './address'
import { createCases } from './cases'
import { type FlowInfo, placeOf } from './catalog'
import { reachOf } from './coverage'
import { optionsOf } from './decisions'
import { createDetail } from './detail'
import { duration, h, isTyping, mark, plural, setText } from './dom'
import { createMap } from './map'
import { applyPanes, createPaneToggle, createSplitter } from './panes'
import { outcomesOf } from './path'
import { createPlayer, momentsOfRoute } from './player'
import { isSettled, onResults, outcomeOf, phaseOf, tally } from './results'
import { createRoutes } from './routes'
import { isBusy, lastSession, run, stop } from './runner'
import { headingOf, itemAt, readScene, sideNames } from './scene'
import { onSettings, settings } from './settings'
import { createTransport } from './transport'

export interface View {
  readonly element: HTMLElement
  update(): void
  close(): void
}

type PaneName = 'tests' | 'map' | 'details'

const PHASE = { idle: 'Not run', running: 'Running', done: 'Passed', failed: 'Failed' }

export function createWorkflow(info: FlowInfo): View {
  const { flow, runs, routes } = info

  /** On a phone one pane is on screen. Wide screens ignore this. */
  const showPane = (name: PaneName) => {
    element.dataset.pane = name
    for (const button of paneNames.children)
      mark(button, 'aria-pressed', String(button.getAttribute('data-name') === name))
  }

  const choose = (item: Run | Route) => {
    go({ item: placeOf(item), other: '', list: item.kind === 'run' ? 'cases' : 'routes' })
    showPane('map')
  }
  const compareWith = (item: Run | Route) => {
    const place = placeOf(item)
    const { item: first, other } = address()
    if (!first || first === place) return choose(item)
    go({ other: other === place ? '' : place })
    showPane('map')
  }

  const player = createPlayer(() => render())
  const map = createMap(info, {
    select: (step) => {
      go({ step: address().step === step ? '' : step })
      if (address().step) showPane('details')
    },
    fold: (step, isFolded) => {
      const folded = new Set(address().folded)
      if (isFolded) folded.add(step)
      else folded.delete(step)
      go({ folded }, { isTyping: true })
    },
    pick: (step, text) => {
      const picks = new Map(address().picks)
      if (text) picks.set(step, text)
      else picks.delete(step)
      go({ picks, item: '', other: '' })
    },
  })
  const cases = createCases(info, { choose, compare: compareWith })
  const ways = createRoutes(info, { choose, compare: compareWith })
  const transport = createTransport(player)
  const detail = createDetail(info, player)

  // Above the panes
  const chip = h('span', { class: 'chip chip-wide' })
  const passed = h('span', {})
  const covered = h('span', { class: 'facts-more' })
  const facts = h('p', { class: 'facts', role: 'status' }, passed, covered)
  const again = h(
    'button',
    {
      type: 'button',
      class: 'button button-line',
      click: () => run(runs.filter((item) => outcomeOf(item)?.state === 'failed')),
    },
    'Rerun failed',
  )
  const all = h('button', {
    type: 'button',
    class: 'button run-all',
    click: () => (isBusy() ? stop() : run(runs)),
  })
  const about = flow.graph.description ?? ''
  const head = h(
    'div',
    { class: 'bar' },
    chip,
    h('p', { class: 'about', title: about }, about),
    facts,
    again,
    all,
  )

  // Left
  const listNames = (['cases', 'routes'] as const).map((list) =>
    h(
      'button',
      {
        type: 'button',
        'data-list': list,
        click: () => go({ list, item: '', other: '', query: '' }),
      },
      list === 'cases' ? plural(runs.length, 'case') : plural(routes.length, 'route'),
    ),
  )
  const left = h(
    'aside',
    { class: 'pane left', 'aria-label': 'Tests' },
    h('div', { class: 'tabs' }, ...listNames),
    cases.element,
    ways.element,
  )

  // Middle
  let find = ''
  const finder = h('input', {
    type: 'search',
    class: 'field find',
    placeholder: 'Find a step',
    'aria-label': 'Find a step',
    'aria-keyshortcuts': '/',
    autocomplete: 'off',
    spellcheck: 'false',
    input: () => {
      find = finder.value
      render()
      const [first] = map.matches(find)
      if (first) map.reveal(first)
    },
  })
  const found = h('span', { class: 'found', role: 'status' })
  const toggles = { left: createPaneToggle('left'), right: createPaneToggle('right') }
  const foldAll = h('button', {
    type: 'button',
    class: 'button button-line button-small',
    click: () =>
      go({ folded: new Set(address().folded.size ? [] : info.children) }, { isTyping: true }),
  })
  foldAll.hidden = !info.children.length
  const heading = h('span', { class: 'map-heading' })
  const sides = [h('span', { class: 'map-side' }), h('span', { class: 'map-side' })] as const
  const scroller = h('div', { class: 'map-scroll' }, map.element)
  const middle = h(
    'section',
    { class: 'pane middle', 'aria-label': 'Map' },
    h('div', { class: 'map-tools' }, toggles.left, finder, found, foldAll, toggles.right),
    h('div', { class: 'map-head' }, h('span', {}, 'Step'), heading, ...sides),
    scroller,
    transport.element,
  )

  const splitters = { left: createSplitter('left'), right: createSplitter('right') }
  const paneNames = h(
    'nav',
    { class: 'pane-names', 'aria-label': 'Panes' },
    ...(['tests', 'map', 'details'] as const).map((name) =>
      h(
        'button',
        { type: 'button', 'data-name': name, click: () => showPane(name) },
        { tests: 'Tests', map: 'Map', details: 'Details' }[name],
      ),
    ),
  )
  const element = h(
    'main',
    { class: 'workflow' },
    head,
    h('div', { class: 'panes' }, left, splitters.left, middle, splitters.right, detail.element),
    paneNames,
  )
  const start = address()
  showPane(start.step ? 'details' : start.item ? 'map' : 'tests')

  /** The reader scrolled during a replay, so the map stops following it. */
  let isFollowing = true
  for (const type of ['wheel', 'touchmove', 'pointerdown'])
    scroller.addEventListener(
      type,
      () => {
        isFollowing = false
      },
      { passive: true },
    )

  const renderHead = () => {
    const count = tally(runs)
    const phase = phaseOf(count)
    setText(chip, phase === 'idle' && count.passed ? 'Partly run' : PHASE[phase])
    mark(chip, 'data-phase', phase)
    const reach = reachOf(info)
    setText(passed, `${count.passed} of ${count.total} passed`)
    setText(covered, `, ${reach.percent}% covered, ${duration(count.ms)}`)
    again.disabled = !count.failed || isBusy()
    setText(all, isBusy() ? 'Stop' : `Run ${plural(runs.length, 'case')}`)
    all.disabled = !runs.length
  }

  const render = () => {
    const now = address()
    const scene = readScene(info, now, player)
    const canPick = now.list === 'routes' && !scene.item
    renderHead()
    applyPanes(element, splitters, toggles)
    cases.element.hidden = now.list !== 'cases'
    ways.element.hidden = now.list !== 'routes'
    for (const button of listNames)
      mark(button, 'aria-pressed', String(button.dataset.list === now.list))
    if (now.list === 'cases') cases.update()
    else ways.update()
    map.show({
      path: scene.path,
      other: scene.otherPath,
      different: new Set(scene.differences.map((difference) => difference.step)),
      selected: now.step,
      folded: now.folded,
      find,
      options: canPick ? optionsOf(info, now) : undefined,
      picks: now.picks,
    })
    const matches = map.matches(find).length
    setText(found, find.trim() ? `${matches} found` : '')
    setText(foldAll, now.folded.size ? 'Unfold children' : 'Fold children')
    setText(heading, headingOf(scene, now.list))
    const isCompared = scene.other !== undefined
    heading.hidden = isCompared
    const names = sideNames(scene)
    for (const [i, side] of sides.entries()) {
      side.hidden = !isCompared
      const name = names[i] ?? ''
      if (side.title !== name) side.replaceChildren(h('b', {}, i ? 'B' : 'A'), ` ${name}`)
      side.title = name
    }
    transport.update(
      isCompared
        ? 'Replay works on one case at a time.'
        : scene.item
          ? 'Nothing recorded yet.'
          : 'Choose a case or a route to replay it.',
    )
    detail.update(scene)
    if (player.isPlaying && settings().follow && isFollowing) {
      const changes = player.moments[player.position - 1]?.changes ?? []
      const active = changes.flatMap((one) => ('stop' in one ? one.stop : [])).at(-1)
      if (active) map.reveal(active)
    }
  }

  /** Give the player what the selection has recorded. */
  let loaded = ''
  let wasSettled = true
  const load = (shouldPlay: boolean) => {
    const { item: place, other } = address()
    const item = itemAt(info, place)
    isFollowing = true
    loaded = `${place} ${other}`
    if (!item || other) player.load([], false)
    else if (item.kind === 'route')
      player.load(momentsOfRoute(item.steps, info.titles, outcomesOf(item)), false)
    else player.load(outcomeOf(item)?.moments ?? [], shouldPlay)
  }

  const update = () => {
    const { item: place, other } = address()
    if (`${place} ${other}` !== loaded) {
      load(false)
      // A link names a case, not its result, so the case has to run before it can be shown.
      const missing = [itemAt(info, place), itemAt(info, other)].filter(
        (item): item is Run => item?.kind === 'run' && !outcomeOf(item),
      )
      wasSettled = !missing.length
      if (missing.length) run(missing)
    }
    render()
    if (address().list === 'cases') cases.reveal()
    else ways.reveal()
    if (address().step) map.reveal(address().step)
  }

  const stopResults = onResults((changed) => {
    const item = itemAt(info, address().item)
    if (item?.kind === 'run' && changed.has(item)) {
      const isNow = isSettled(outcomeOf(item))
      // Replay a case the reader asked for, but not each of the many in a full run.
      if (isNow && !wasSettled) load(!address().other && lastSession()?.items.length === 1)
      wasSettled = isNow
    }
    render()
  })
  const stopSettings = onSettings(render)

  const nextMatch = () => {
    const matches = map.matches(find)
    const next = matches[(matches.indexOf(address().step) + 1) % matches.length]
    if (!next) return
    go({ step: next })
    map.reveal(next)
  }
  const onKey = (event: KeyboardEvent) => {
    if (document.querySelector('dialog[open], .menu:popover-open')) return
    if (event.key === 'Enter' && event.target === finder) return nextMatch()
    if (event.key === 'Escape') {
      const { step, other, item } = address()
      if (find) {
        find = finder.value = ''
        // Leave the field too, so the next key is a shortcut again.
        finder.blur()
        render()
      } else if (step) go({ step: '' })
      else if (other) go({ other: '' })
      else if (item) go({ item: '' })
      return
    }
    if (event.key === '/' && !isTyping(event)) {
      event.preventDefault()
      finder.focus()
      return
    }
    transport.onKey(event)
  }
  document.addEventListener('keydown', onKey)

  return {
    element,
    update,
    close() {
      player.stop()
      stopResults()
      stopSettings()
      document.removeEventListener('keydown', onKey)
    },
  }
}
