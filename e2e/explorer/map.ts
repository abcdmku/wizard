/** A workflow from top to bottom, one row per step, with what happened at the end of the row. */
import { stepsAround, toFlowMap } from '@openwizard/core/inspect'
import type { FlowInfo } from './catalog'
import type { Option } from './decisions'
import { capital, h, mark, prefersStill } from './dom'
import type { Path } from './path'
import { createRails } from './rails'
import { createRow, type RowView } from './row'
import { settings } from './settings'

export interface MapView {
  readonly path?: Path | undefined
  readonly other?: Path | undefined
  /** Steps where two compared paths part. */
  readonly different?: ReadonlySet<string>
  readonly selected: string
  readonly folded: ReadonlySet<string>
  /** Text that the reader is looking for. */
  readonly find: string
  /** Outcomes to choose from, when the reader narrows the routes. */
  readonly options?: ReadonlyMap<string, readonly Option[]> | undefined
  readonly picks: ReadonlyMap<string, string>
}

export interface MapActions {
  select(step: string): void
  fold(step: string, isFolded: boolean): void
  pick(step: string, text: string): void
}

const LANE = 24

const rowHeight = () => {
  const { density, descriptions } = settings()
  if (density === 'compact') return 30
  return descriptions ? 52 : 40
}

const pathOf = (key: string) => JSON.parse(key) as string[]
const isInside = (key: string, owner: string) => {
  const [step, path] = [pathOf(key), pathOf(owner)]
  return step.length > path.length && path.every((id, i) => step[i] === id)
}

/** The states a folded child can have, from the one that matters most. */
const WORST = ['failed', 'retrying', 'waiting', 'running', 'undone', 'done', 'lit', 'skipped']

/** A folded child answers for the steps inside it. */
function withFolded(path: Path | undefined, folded: ReadonlySet<string>): Path | undefined {
  if (!path || !folded.size) return path
  const stops = new Map(path.stops)
  for (const owner of folded) {
    const inside = [...stops].filter(([key]) => key === owner || isInside(key, owner))
    const [worst] = inside
      .map(([, state]) => state)
      .sort((a, b) => WORST.indexOf(a.kind) - WORST.indexOf(b.kind))
    if (worst) stops.set(owner, worst)
  }
  return { ...path, stops }
}

export function createMap(info: FlowInfo, actions: MapActions) {
  const { graph } = info.flow
  const element = h('div', { class: 'flow-map' })
  let rows = new Map<string, ReturnType<typeof createRow>>()
  let rails: ReturnType<typeof createRails> | undefined
  let drawn = ''
  let view: MapView | undefined
  let cursor = ''

  const draw = (folded: ReadonlySet<string>) => {
    const row = rowHeight()
    const map = toFlowMap(graph, { row, lane: LANE, collapsed: [...folded].map(pathOf) })
    rails = createRails(map, 7)
    rows = new Map(
      map.stops.map((stop) => {
        const item = createRow(stop, folded, actions)
        return [item.key, item]
      }),
    )
    const children = map.children.map((child) => {
      const box = h('div', { class: 'flow-child' })
      box.style.top = `${child.firstRow * row}px`
      box.style.height = `${(child.lastRow - child.firstRow + 1) * row}px`
      box.style.left = `${child.lane * LANE}px`
      return box
    })
    element.style.setProperty('--rails', `${map.width}px`)
    element.style.setProperty('--row', `${row}px`)
    mark(element, 'data-folds', info.children.length > 0)
    element.replaceChildren(
      ...children,
      h('ol', { 'aria-label': 'Steps' }, ...[...rows.values()].map((item) => item.element)),
      rails.element,
    )
  }

  /** Steps that match what the reader types. */
  const matches = (find: string): string[] => {
    const words = find.toLowerCase().split(/\s+/).filter(Boolean)
    if (!words.length) return []
    return [...rows.values()]
      .filter((row) => words.every((word) => row.words.includes(word)))
      .map((row) => row.key)
  }

  const fadedBy = ({ find, selected }: MapView): ReadonlySet<string> => {
    const keys = [...rows.keys()]
    if (find.trim()) {
      const kept = new Set(matches(find))
      return new Set(keys.filter((key) => !kept.has(key)))
    }
    const step = info.steps.get(selected)
    if (!step || !settings().focus) return new Set()
    const { before, after } = stepsAround(graph, step)
    return new Set(
      keys.filter((key) => {
        const other = info.steps.get(key)
        return other && other !== step && !before.has(other) && !after.has(other)
      }),
    )
  }

  const show = (next: MapView) => {
    view = next
    // A child inside a folded child is gone already.
    const folded = new Set([...next.folded].filter((key) => info.children.includes(key)))
    const { density, descriptions } = settings()
    const shape = JSON.stringify([...folded, density, descriptions])
    if (shape !== drawn) {
      drawn = shape
      const hadFocus = element.contains(document.activeElement)
      draw(folded)
      if (hadFocus) rows.get(cursor)?.button.focus()
    }
    const faded = fadedBy(next)
    const path = withFolded(next.path, folded)
    const other = withFolded(next.other, folded)
    rails?.show({ path, other, faded })
    mark(element, 'data-live', path !== undefined)
    mark(element, 'data-compare', other !== undefined)
    if (!rows.has(cursor)) cursor = [...rows.keys()][0] ?? ''
    if (rows.has(next.selected)) cursor = next.selected
    for (const [key, row] of rows) {
      const state: RowView = {
        state: path?.stops.get(key),
        other: other?.stops.get(key),
        isLive: path !== undefined,
        isCompared: other !== undefined,
        isDifferent: next.different?.has(key) ?? false,
        isSelected: key === next.selected,
        isFaded: faded.has(key),
        options: next.options?.get(key),
        pick: next.picks.get(key) ?? '',
      }
      row.show(state)
      row.button.tabIndex = key === cursor ? 0 : -1
    }
  }

  const reveal = (key: string) =>
    rows.get(key)?.element.scrollIntoView({
      block: 'nearest',
      behavior: prefersStill() ? 'auto' : 'smooth',
    })

  const focusRow = (key: string | undefined) => {
    const row = key === undefined ? undefined : rows.get(key)
    if (!row) return
    const last = rows.get(cursor)
    if (last) last.button.tabIndex = -1
    cursor = row.key
    row.button.tabIndex = 0
    row.button.focus()
  }

  element.addEventListener('keydown', (event) => {
    if (!(event.target instanceof HTMLButtonElement) || !view) return
    const keys = [...rows.keys()]
    const index = keys.indexOf(cursor)
    const isChild = info.children.includes(cursor)
    if (event.key === 'ArrowDown') focusRow(keys[index + 1])
    else if (event.key === 'ArrowUp') focusRow(keys[index - 1])
    else if (event.key === 'Home') focusRow(keys[0])
    else if (event.key === 'End') focusRow(keys.at(-1))
    else if (event.key === 'ArrowRight' && isChild) actions.fold(cursor, false)
    else if (event.key === 'ArrowLeft') {
      const owner = info.children.filter((key) => key === cursor || isInside(cursor, key)).at(-1)
      if (!owner) return
      cursor = owner
      actions.fold(owner, true)
    } else return
    event.preventDefault()
  })

  return { element, show, reveal, matches }
}

/** `Waits for paid, times out after 15m`. */
export const sentence = (notes: readonly string[]) =>
  capital(notes.map((note) => note.charAt(0).toLowerCase() + note.slice(1)).join(', '))
