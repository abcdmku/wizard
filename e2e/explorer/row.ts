/** One step on the map: its name, what it is for, and what happened to it. */
import type { FlowMapStop } from '@openwizard/core/inspect'
import { keyOf } from './catalog'
import type { Option } from './decisions'
import { h, mark, plural, setLine, setText } from './dom'
import { statusIcon } from './icons'
import type { MapActions } from './map'
import { sentence } from './map'
import type { StopState } from './words'

export interface RowView {
  readonly state: StopState | undefined
  readonly other: StopState | undefined
  /** Something is on the map, so the notes say what happened instead of what the step does. */
  readonly isLive: boolean
  readonly isCompared: boolean
  readonly isDifferent: boolean
  readonly isSelected: boolean
  readonly isFaded: boolean
  readonly options: readonly Option[] | undefined
  readonly pick: string
}

function createPicker(key: string, title: string, pick: MapActions['pick']) {
  const element = h('select', {
    class: 'pick',
    'aria-label': `Outcome at ${title}`,
    change: () => pick(key, element.value),
  })
  let shown = ''
  const show = (options: readonly Option[] | undefined, value: string) => {
    element.hidden = !options
    if (!options) return
    const next = JSON.stringify(options)
    if (next !== shown) {
      shown = next
      element.replaceChildren(
        h('option', { value: '' }, 'Any outcome'),
        ...options.map(({ text, count }) =>
          h('option', { value: text, disabled: count === 0 }, `${text} (${count})`),
        ),
      )
    }
    element.value = value
    element.title = value || 'Any outcome'
    mark(element, 'data-picked', value !== '')
  }
  return { element, show }
}

/** The outcome of one side of a comparison. */
function createSide(name: string) {
  const icon = statusIcon()
  const text = h('span', {})
  const element = h('span', { class: 'side' }, icon.element, text)
  const show = (state: StopState | undefined) => {
    icon.set(state?.kind ?? 'idle')
    const words = state ? state.text || 'Runs' : 'Not reached'
    setText(text, words)
    element.title = `${name}: ${words}`
  }
  return { element, show }
}

export function createRow(stop: FlowMapStop, folded: ReadonlySet<string>, actions: MapActions) {
  const { step, title, notes, hidden } = stop
  const key = keyOf(stop)
  const about = sentence(notes)
  const inside = hidden === undefined ? '' : `${plural(hidden, 'step')} inside`
  const note = h('span', { class: 'flow-note' })
  const sides = [createSide('A'), createSide('B')] as const
  const button = h(
    'button',
    { type: 'button', class: 'flow-row', click: () => actions.select(key) },
    h('span', { class: 'flow-line' }, h('strong', { title }, title), note),
    h('span', { class: 'flow-about', title: step.description }, step.description ?? ''),
    ...sides.map((side) => side.element),
  )
  const picker = createPicker(key, title, actions.pick)
  const isFolded = folded.has(key)
  const fold =
    step.child &&
    h('button', {
      type: 'button',
      class: 'fold',
      tabindex: -1,
      'aria-expanded': String(!isFolded),
      'aria-label': `${isFolded ? 'Unfold' : 'Fold'} ${title}`,
      title: isFolded ? `Unfold ${hidden} steps (Right)` : 'Fold (Left)',
      click: () => actions.fold(key, !isFolded),
    })
  const element = h('li', { 'data-step': key }, button, fold, picker.element)

  const show = (view: RowView) => {
    const { state, options } = view
    mark(element, 'data-state', view.isLive ? (state?.kind ?? 'idle') : undefined)
    mark(element, 'data-faded', view.isFaded)
    mark(element, 'data-different', view.isDifferent)
    mark(button, 'aria-pressed', String(view.isSelected))
    const words = view.isLive ? (state?.text ?? '') : about
    setLine(note, view.isLive && hidden ? [words, inside].filter(Boolean).join(', ') : words)
    note.hidden = view.isCompared || options !== undefined
    for (const side of sides) side.element.hidden = !view.isCompared
    if (view.isCompared) {
      sides[0].show(state)
      sides[1].show(view.other)
    }
    picker.show(view.isCompared ? undefined : options, view.pick)
  }
  const words = [title, step.id, step.description, ...notes, ...(step.waitsFor ?? [])]
    .join(' ')
    .toLowerCase()
  return { key, element, button, words, show }
}
