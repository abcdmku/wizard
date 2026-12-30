/** What a reader can change about the panel, what an app can fix, and what is remembered. */
import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import { useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { Devtools, type DevtoolsProps, type DevtoolsView } from '../src'
import { makeRun, runToWait } from './fixture'

let run: ReturnType<typeof makeRun>['run']
beforeEach(() => {
  run = makeRun().run
})
afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.restoreAllMocks()
  run.dispose()
})

const show = (props: Partial<DevtoolsProps> = {}) =>
  render(<Devtools source={run} defaultView={{ open: true }} {...props} />)
const panel = () => screen.getByRole('region', { name: 'Devtools' })
const panes = () =>
  [...panel().querySelectorAll<HTMLElement>('.owd-pane')].map((pane) => pane.ariaLabel)
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }))
const choose = (name: string) => fireEvent.click(screen.getByRole('radio', { name }))
const toggle = (name: string) => fireEvent.click(screen.getByRole('checkbox', { name }))
const edge = (name: string) => screen.getByRole('separator', { name })

describe('the panel', () => {
  it('docks to three sides, keeps a size for each direction and fills the window', () => {
    show({ defaultView: { open: true, height: 400, width: 500 }, title: 'Orders' })
    expect(panel().textContent).toContain('Orders')
    expect(panel().style.height).toBe('400px')
    fireEvent.keyDown(edge('Resize the panel'), { key: 'ArrowUp' })
    expect(panel().style.height).toBe('424px')
    choose('Right')
    expect(panel().dataset.position).toBe('right')
    fireEvent.keyDown(edge('Resize the panel'), { key: 'ArrowRight' })
    expect(panel().style.width).toBe('476px')
    choose('Left')
    fireEvent.keyDown(edge('Resize the panel'), { key: 'ArrowRight' })
    expect(panel().style.width).toBe('500px')
    choose('Bottom')
    expect(panel().style.height).toBe('424px')
    press('Fill the window')
    expect(panel().style.height).toBe('')
    expect(screen.queryByRole('separator', { name: 'Resize the panel' })).toBeNull()
    press('Dock the panel')
    expect(panel().style.height).toBe('424px')
  })

  it('hides and moves panes, and never hides the last one', () => {
    show()
    expect(panes()).toEqual(['Map', 'Step', 'Events'])
    press('Move Events earlier')
    expect(panes()).toEqual(['Map', 'Events', 'Step'])
    toggle('Step')
    toggle('Map')
    expect(panes()).toEqual(['Events'])
    expect(screen.getByRole<HTMLInputElement>('checkbox', { name: 'Events' }).disabled).toBe(true)
    toggle('Map')
    toggle('Step')
    expect(panes()).toEqual(['Map', 'Step', 'Events'])
  })

  it('moves room between two neighbours and leaves the third alone', () => {
    show()
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockReturnValue(
      new DOMRect(0, 0, 400, 300),
    )
    const grow = () =>
      [...panel().querySelectorAll<HTMLElement>('.owd-pane')].map((pane) =>
        Number(pane.style.flexGrow),
      )
    expect(grow()).toEqual([6, 4, 4])
    // 400 of 800 pixels, plus one step of 24.
    fireEvent.keyDown(edge('Resize Map and Step'), { key: 'ArrowRight' })
    expect(grow()).toEqual([5.3, 4.7, 4])
  })

  it('changes the density, folds child wizards and stops fading, from the menu', async () => {
    await runToWait(run)
    show()
    const rows = () => within(panel()).getAllByRole('treeitem').length
    const all = rows()
    fireEvent.click(screen.getByRole('switch', { name: 'Fold child wizards' }))
    expect(rows()).toBe(all - 2)
    choose('Comfortable')
    expect(
      panel().querySelector<HTMLElement>('.owd-map')?.style.getPropertyValue('--owd-row'),
    ).toBe('38px')
    fireEvent.click(screen.getByRole('treeitem', { name: /^Rejected/ }))
    const faded = () => panel().querySelectorAll('[data-faded]').length
    expect(faded()).toBeGreaterThan(0)
    fireEvent.click(screen.getByRole('switch', { name: 'Focus the path' }))
    expect(faded()).toBe(0)
    press('Reset to defaults')
    expect(rows()).toBe(all)
    expect(
      screen.getByRole<HTMLButtonElement>('button', { name: 'Reset to defaults' }).disabled,
    ).toBe(true)
  })
})

describe('what is remembered', () => {
  it('comes back after a reload, without the selection and the filters', async () => {
    await runToWait(run)
    const { unmount } = show()
    choose('Right')
    toggle('Events')
    fireEvent.click(screen.getByRole('treeitem', { name: /^Gate/ }))
    unmount()
    show()
    expect(panel().dataset.position).toBe('right')
    expect(panes()).toEqual(['Map', 'Step'])
    expect(screen.queryByRole('treeitem', { selected: true })).toBeNull()
  })

  it('is kept per key, and not at all with storageKey={false}', () => {
    const first = show({ storageKey: 'one' })
    choose('Left')
    first.unmount()
    const second = show({ storageKey: 'two' })
    expect(panel().dataset.position).toBe('bottom')
    second.unmount()
    const third = show({ storageKey: false })
    choose('Left')
    third.unmount()
    expect(Object.keys(localStorage)).toEqual(['one'])
  })

  it('ignores broken settings, and works when the browser blocks storage', () => {
    localStorage.setItem(
      'openwizard-devtools',
      JSON.stringify({ position: 'top', panes: ['map', 'map'], height: -4, density: 'compact' }),
    )
    const first = show()
    expect(panel().dataset.position).toBe('bottom')
    expect(panes()).toEqual(['Map', 'Step', 'Events'])
    first.unmount()
    localStorage.setItem('openwizard-devtools', 'not json')
    const second = show()
    expect(panes()).toHaveLength(3)
    second.unmount()
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('blocked')
    })
    show()
    choose('Right')
    expect(panel().dataset.position).toBe('right')
  })
})

describe('what an app can hold', () => {
  it('holds a setting until the app changes it, and tells the app what the reader wants', () => {
    const seen: DevtoolsView[] = []
    function Page() {
      const [open, setOpen] = useState(true)
      return (
        <>
          <Devtools
            source={run}
            view={{ open, position: 'right' }}
            onViewChange={(view) => {
              seen.push(view)
              setOpen(view.open)
            }}
          />
          <p>{open ? 'open' : 'closed'}</p>
        </>
      )
    }
    render(<Page />)
    choose('Left')
    expect(panel().dataset.position).toBe('right')
    expect(seen.at(-1)?.position).toBe('left')
    // The reader keeps the settings the app leaves out.
    toggle('Events')
    expect(panes()).toEqual(['Map', 'Step'])
    press('Close the devtools')
    expect(screen.getByText('closed')).toBeTruthy()
    // What the app holds is not the reader's to remember.
    expect(JSON.parse(localStorage.getItem('openwizard-devtools') ?? '')).toEqual({
      panes: ['map', 'step'],
    })
  })

  it('selects a step and filters the events from outside', async () => {
    await runToWait(run)
    show({ view: { open: true, selected: 'pack/count', filter: { kind: 'failures' } } })
    expect(screen.getByRole('treeitem', { selected: true }).textContent).toContain('Count')
    expect(screen.getByText('Events appear here as the run moves.')).toBeTruthy()
  })
})
