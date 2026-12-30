import { type ComponentType, useState } from 'react'

type Panel = ComponentType<{ readonly onClose: () => void }>

/** Opens the real panel over this page. It loads on request, because no other page needs it. */
export function DevtoolsDemo() {
  const [state, setState] = useState<'closed' | 'loading' | Panel>('closed')
  const open = async () => {
    setState('loading')
    const { DevtoolsPanel } = await import('./devtools-panel')
    setState(() => DevtoolsPanel)
  }
  const OpenPanel = typeof state === 'function' ? state : null
  return (
    <div className="frame run-bar devtools-demo">
      <span className="run-hint">An order runs on this page, with the panel attached to it.</span>
      <div className="run-actions">
        <button type="button" className="button" onClick={open} disabled={state !== 'closed'}>
          {OpenPanel ? 'Panel is open' : 'Open the panel'}
        </button>
      </div>
      {OpenPanel && <OpenPanel onClose={() => setState('closed')} />}
    </div>
  )
}
