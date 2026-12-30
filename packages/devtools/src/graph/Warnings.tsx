import type { Manifest } from '@openwizard/core/inspect'
import type { ReactElement } from 'react'

/** What the compiler found odd about the wizard. */
export function Warnings({ graph }: { readonly graph: Manifest }): ReactElement | null {
  const count = graph.warnings.length
  if (count === 0) return null
  return (
    <details className="owd-warnings">
      <summary>{count === 1 ? '1 warning' : `${count} warnings`} about this wizard</summary>
      <ul>
        {graph.warnings.map((warning) => (
          <li key={`${warning.code}:${warning.path.join('/')}:${warning.step}:${warning.message}`}>
            {warning.message}
          </li>
        ))}
      </ul>
    </details>
  )
}
