import type { Run } from '@openwizard/core'
import { Devtools } from '@openwizard/devtools'
import '@openwizard/devtools/style.css'
import type { signup } from '../learn/form' // the wizard from Forms

export function SignupTools({ run }: { run: Run<typeof signup> }) {
  return <Devtools source={run} />
}

export function SupportTools({ run }: { run: Run<typeof signup> }) {
  return (
    <Devtools
      source={run}
      defaultView={{ open: true, position: 'right' }}
      view={{ theme: 'dark' }}
      redact={(key, value) => (key === 'email' ? 'hidden' : value)}
      actions={({ status }) => (
        <button type="button" disabled={status !== 'done'} onClick={() => run.reset()}>
          Start over
        </button>
      )}
    />
  )
}
