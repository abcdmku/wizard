/** Ways to read a large flow: one path, folded child wizards, a search, the keyboard, the bars. */
import { inspect } from '@openwizard/core/inspect'
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { type StepStatusMap, WizardGraph, type WizardGraphProps } from '../src'
import { pipeline } from './fixture'

afterEach(() => {
  cleanup()
  vi.restoreAllMocks()
})

const graph = inspect(pipeline)
const show = (props: Partial<WizardGraphProps> = {}) =>
  render(<WizardGraph graph={graph} {...props} />)
const rows = () => screen.getAllByRole('treeitem')
const row = (name: RegExp) => screen.getByRole('treeitem', { name })
const titles = (items: readonly Element[]) =>
  items.map((item) => item.querySelector('strong')?.textContent)
const faded = () => titles(rows().filter((item) => item.dataset.faded !== undefined))
const finder = () => screen.getByRole<HTMLInputElement>('searchbox', { name: 'Find a step' })
const find = (value: string) => fireEvent.change(finder(), { target: { value } })
const key = (name: string, target: Element = document.activeElement ?? document.body) =>
  fireEvent.keyDown(target, { key: name })

describe('one path', () => {
  it('fades what cannot lead to the selected step or follow from it, unless told not to', () => {
    const { rerender } = show()
    expect(faded()).toEqual([])
    fireEvent.click(row(/^Normalize/))
    expect(faded().sort()).toEqual(['Enrich', 'Orphan'])
    rerender(<WizardGraph graph={graph} focus={false} />)
    expect(faded()).toEqual([])
  })
})

describe('child wizards', () => {
  it('fold into one row that counts the steps it hides', () => {
    const seen: Readonly<Record<string, boolean>>[] = []
    show({ onFoldsChange: (folds) => seen.push(folds) })
    const all = rows().length
    expect(row(/^Pack Runs/).getAttribute('aria-expanded')).toBe('true')
    fireEvent.click(row(/^Pack Runs/).querySelector('[data-fold]') ?? document.body)
    expect(rows()).toHaveLength(all - 2)
    expect(row(/^Pack Runs/).textContent).toContain('2 steps')
    // Folding is not selecting.
    expect(screen.queryByRole('treeitem', { selected: true })).toBeNull()
    expect(seen).toEqual([{ pack: true }])
  })

  it('start folded with `fold`, except the ones in `folds`', () => {
    const { rerender } = show({ fold: true })
    expect(screen.queryByRole('treeitem', { name: /^Count/ })).toBeNull()
    rerender(<WizardGraph graph={graph} fold folds={{ pack: false }} />)
    expect(row(/^Count/)).toBeTruthy()
  })

  it('show the worst state inside while they are folded', () => {
    const statuses: StepStatusMap = {
      pack: { status: 'active', phase: 'waiting' },
      'pack/count': { status: 'failed' },
      'pack/packed': { status: 'active', phase: 'running' },
    }
    const { rerender } = show({ statuses, fold: true })
    expect(row(/^Pack/).textContent).toContain('Failed inside')
    expect(row(/^Pack/).dataset.state).toBe('failed')
    rerender(<WizardGraph graph={graph} statuses={statuses} />)
    expect(row(/^Pack Waiting inside/).dataset.state).toBe('waiting')
  })
})

describe('the search', () => {
  it('finds a step by title, event or note, opens folded children, and goes on with Enter', () => {
    show({ fold: true })
    expect(screen.getByText('14 steps')).toBeTruthy()
    find('payment.captured')
    expect(titles(rows()).filter((title) => !faded().includes(title))).toEqual(['Await payment'])
    find('packed')
    expect(row(/^Packed/).dataset.faded).toBeUndefined()
    find('re')
    const matches = titles(rows()).filter((title) => !faded().includes(title))
    expect(matches.length).toBeGreaterThan(2)
    const selected = () => titles(screen.getAllByRole('treeitem', { selected: true }))
    key('Enter', finder())
    expect(selected()).toEqual([matches[0]])
    key('Enter', finder())
    expect(selected()).toEqual([matches[1]])
    fireEvent.keyDown(finder(), { key: 'Enter', shiftKey: true })
    expect(selected()).toEqual([matches[0]])
    key('Escape', finder())
    expect(finder().value).toBe('')
    expect(document.activeElement?.getAttribute('role')).toBe('treeitem')
  })

  it('leaves the child wizard of a match open afterwards', () => {
    show({ fold: true })
    find('count')
    key('Enter', finder())
    find('')
    expect(row(/^Count/).getAttribute('aria-selected')).toBe('true')
  })

  it('starts with / from the map, and not while typing', () => {
    show()
    rows()[0]?.focus()
    key('/')
    expect(document.activeElement).toBe(finder())
    expect(fireEvent.keyDown(finder(), { key: '/' })).toBe(true)
  })

  it('can be held by the app, and left out', () => {
    const seen: string[] = []
    const { rerender } = show({ find: 'gate', onFindChange: (text) => seen.push(text) })
    find('form')
    expect(seen).toEqual(['form'])
    expect(finder().value).toBe('gate')
    rerender(<WizardGraph graph={graph} showFind={false} />)
    expect(screen.queryByRole('searchbox')).toBeNull()
  })
})

describe('the keyboard', () => {
  it('has one tab stop, moves up and down, folds, selects and clears', () => {
    show()
    const stops = () => rows().filter((item) => item.tabIndex === 0)
    expect(stops()).toHaveLength(1)
    rows()[0]?.focus()
    key('ArrowDown')
    expect(document.activeElement).toBe(rows()[1])
    expect(stops()).toEqual([rows()[1]])
    key('End')
    expect(document.activeElement).toBe(rows().at(-1))
    key('Home')
    key('ArrowUp')
    expect(document.activeElement).toBe(rows()[0])

    row(/^Pack Runs/).focus()
    const all = rows().length
    key('ArrowLeft')
    expect(rows()).toHaveLength(all - 2)
    key('ArrowRight')
    expect(rows()).toHaveLength(all)
    key('Enter')
    expect(row(/^Pack Runs/).getAttribute('aria-selected')).toBe('true')
    key('Escape')
    expect(row(/^Pack Runs/).getAttribute('aria-selected')).toBe('false')
  })
})

describe('following the run', () => {
  /** jsdom has no layout: each row is 30 pixels high in a box of 60. */
  function measure() {
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(30)
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function (
      this: HTMLElement,
    ) {
      return 30 * rows().indexOf(this)
    })
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(60)
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(360)
  }
  const box = () => document.querySelector<HTMLElement>('.owd-scroll') ?? document.body
  const at = (activeStep: string, props: Partial<WizardGraphProps> = {}) => (
    <WizardGraph graph={graph} statuses={{}} activeStep={activeStep} {...props} />
  )

  it('scrolls to the active step until the reader scrolls, and offers the way back', () => {
    measure()
    // Steps nothing leads to come first, so this one is the top row.
    const { rerender } = render(at('orphan'))
    expect(box().scrollTop).toBe(0)
    rerender(at('gate'))
    const there = box().scrollTop
    expect(there).toBeGreaterThan(0)
    fireEvent.wheel(box())
    rerender(at('orphan'))
    expect(box().scrollTop).toBe(there)
    fireEvent.click(screen.getByRole('button', { name: 'Follow the run' }))
    expect(box().scrollTop).toBe(0)
    expect(screen.queryByRole('button', { name: 'Follow the run' })).toBeNull()
  })

  it('shows the owner of a step that is folded away, and stays put with follow={false}', () => {
    measure()
    const { unmount } = render(at('pack/count', { fold: true }))
    expect(box().scrollTop).toBeGreaterThan(0)
    unmount()
    render(at('pack/count', { follow: false }))
    expect(box().scrollTop).toBe(0)
  })
})

describe('the bars', () => {
  const bar = (name: RegExp) => row(name).querySelector<HTMLElement>('.owd-bar')?.style
  const T = 1_700_000_000_000

  it('show when each step was at work, on one scale', () => {
    show({
      statuses: {
        form: { status: 'done', enteredAt: T, endedAt: T + 1_000 },
        ingest: { status: 'done', enteredAt: T + 1_000, endedAt: T + 4_000 },
        normalize: { status: 'skipped', enteredAt: T + 4_000, endedAt: T + 4_000 },
      },
    })
    expect(bar(/^Form/)).toMatchObject({ left: '0%', width: '25%' })
    expect(bar(/^Ingest/)).toMatchObject({ left: '25%', width: '75%' })
    expect(bar(/^Normalize/)).toBeUndefined()
  })

  it('keep their size while the run only waits, however long that takes', () => {
    const waiting = (now: number) => (
      <WizardGraph
        graph={graph}
        now={now}
        statuses={{
          ingest: { status: 'done', enteredAt: T, endedAt: T + 1_000 },
          awaitPayment: { status: 'active', phase: 'waiting', enteredAt: T + 1_000 },
        }}
      />
    )
    const { rerender } = render(waiting(T + 2_000))
    const before = bar(/^Ingest/)?.width
    expect(bar(/^Await payment/)).toMatchObject({ left: before, width: '22%' })
    rerender(waiting(T + 172_800_000))
    expect(bar(/^Ingest/)?.width).toBe(before)
  })

  it('grow in round steps while a step runs, so the others hold still in between', () => {
    const running = (now: number) => (
      <WizardGraph
        graph={graph}
        now={now}
        statuses={{
          form: { status: 'done', enteredAt: T, endedAt: T + 1_000 },
          ingest: { status: 'active', phase: 'running', enteredAt: T + 1_000 },
        }}
      />
    )
    const { rerender } = render(running(T + 2_500))
    expect(bar(/^Form/)?.width).toBe('20%')
    expect(bar(/^Ingest/)?.width).toBe('30%')
    rerender(running(T + 4_500))
    expect(bar(/^Form/)?.width).toBe('20%')
    expect(bar(/^Ingest/)?.width).toBe('70%')
  })

  it('are left out for a clock that stands still, such as the test scheduler', () => {
    show({ statuses: { form: { status: 'done', enteredAt: 5, endedAt: 5 } } })
    expect(document.querySelector('.owd-track')).toBeNull()
  })
})

it('shows what each step is for when there is room, and one line when there is not', () => {
  const described = {
    ...graph,
    nodes: graph.nodes.map((node) => ({ ...node, description: `About ${node.id}` })),
  }
  const { rerender } = render(<WizardGraph graph={described} />)
  expect(within(row(/^Gate/)).getByText('About gate')).toBeTruthy()
  rerender(<WizardGraph graph={described} density="compact" />)
  expect(screen.queryByText('About gate')).toBeNull()
})
