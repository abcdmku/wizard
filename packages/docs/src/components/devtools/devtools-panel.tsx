import '@openwizard/devtools/style.css'
import { Devtools } from '@openwizard/devtools'
import { useRun } from '@openwizard/react'
import { useEffect } from 'react'
import { useTheme } from '../../theme/theme-provider'
import { createServices, order } from '../landing/order-wizard'

const context = { orderId: 'order-1042', amount: 129.5 }

export function DevtoolsPanel({ onClose }: { readonly onClose: () => void }) {
  const { resolvedTheme } = useTheme()
  const run = useRun(() => order.create(context, { deps: createServices() }))
  useEffect(() => {
    if (run.getState().status === 'idle') void run.start()
  }, [run])
  return (
    <Devtools
      source={run}
      context={context}
      view={{ open: true, theme: resolvedTheme }}
      storageKey="openwizard-docs-devtools"
      onViewChange={({ open }) => {
        if (!open) onClose()
      }}
      actions={({ status, isPast }) => (
        <button
          type="button"
          disabled={status !== 'waiting' || isPast}
          onClick={() => void run.send('order.approved', { by: 'dana' })}
        >
          Approve
        </button>
      )}
    />
  )
}
