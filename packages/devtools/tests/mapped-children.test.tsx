import { inspect } from '@openwizard/core/inspect'
import { createMirror, createMirrorSource } from '@openwizard/core/mirror'
import { createLocalTransport } from '@openwizard/core/testing'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { type GraphSelection, overlayOf, StepInspector, WizardGraph } from '../src'
import { mappedParent, mappedProjection } from './mapped-fixture'

afterEach(cleanup)

it('reads each child by index, preserving numeric authored ids and item-specific graph selection', async () => {
  const run = mappedParent.create({ names: ['ada', 'grace'] })
  await run.start()
  await run.whenIdle()
  const snapshot = run.getSnapshot()
  const overlay = overlayOf(run, snapshot)
  expect(overlay.childPaths).toEqual([
    ['batch', '0'],
    ['batch', '0', '0'],
    ['batch', '1'],
    ['batch', '1', '0'],
  ])
  expect(overlay.statuses['batch/0/0/form']).toMatchObject({ status: 'active', phase: 'waiting' })
  expect(overlay.statuses['batch/1/0/form']).toMatchObject({ status: 'active', phase: 'waiting' })
  expect(Object.keys(overlay.statuses).some((key) => key.includes('@each'))).toBe(false)
  const graph = inspect(mappedParent)
  const selected: GraphSelection[] = []
  const view = render(
    <WizardGraph
      graph={graph}
      childPaths={overlay.childPaths}
      statuses={overlay.statuses}
      onSelect={(value) => {
        if (value !== null) selected.push(value)
      }}
    />,
  )
  // Each item is a row of its own, but it has no step record to select.
  fireEvent.click(screen.getByRole('treeitem', { name: /^Item 1/ }))
  expect(selected).toEqual([])
  const forms = screen.getAllByRole('treeitem', { name: 'Form Waiting for input' })
  expect(forms).toHaveLength(2)
  fireEvent.click(forms[1] ?? view.container)
  expect(selected).toEqual([{ id: 'form', path: ['batch', '1', '0'], key: 'batch/1/0/form' }])
  await run.child('batch', 1).child('0').setInput('form', { confirmed: true })
  const inspector = (index: string) => (
    <StepInspector source={run} step="form" path={['batch', index, '0']} graph={graph} />
  )
  view.rerender(inspector('1'))
  expect(view.container.textContent).toContain('Fill in the form and call run.next() to continue.')
  expect(view.container.textContent).toContain('"confirmed": true')
  view.rerender(inspector('0'))
  expect(view.container.textContent).toContain('"confirmed": false')
  run.dispose()
  view.rerender(inspector('1'))
  expect(view.container.textContent).toContain('"confirmed": true')
})

it('reads indexed child arrays from a mirror without confusing the numeric nested flow id', async () => {
  const run = mappedParent.create({ names: ['ada', 'grace'] })
  const source = createMirrorSource(run, mappedProjection)
  const mirror = createMirror<typeof mappedProjection>({
    transport: createLocalTransport(source, { serialize: true }),
  })
  await run.start()
  await run.whenIdle()
  await run.child('batch', 1).child('0').setInput('form', { confirmed: true })
  const { container } = render(
    <StepInspector
      source={mirror}
      step="form"
      path={['batch', '1', '0']}
      graph={inspect(mappedParent)}
    />,
  )
  await waitFor(() => expect(container.textContent).toContain('"confirmed": true'))
  const overlay = overlayOf(mirror, mirror.getSnapshot())
  expect(overlay.statuses['batch/1']).toMatchObject({ status: 'active', phase: 'waiting' })
  expect(overlay.statuses['batch/0/0/form']).toMatchObject({ status: 'active', phase: 'waiting' })
  expect(overlay.statuses['batch/1/0/form']).toMatchObject({ status: 'active', phase: 'waiting' })
  mirror.dispose()
  source.dispose()
  run.dispose()
})
