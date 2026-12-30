/** Switches for the options of the panel, with the code they stand for. */
import type { ReactNode } from 'react'
import { codeOf, type Options } from './options'

export function Playground({
  options,
  onChange,
}: {
  options: Options
  onChange: (options: Options) => void
}) {
  const choice = <K extends 'position' | 'density' | 'theme'>(
    key: K,
    label: string,
    values: readonly Options[K][],
  ) => (
    <Row label={label}>
      <select
        aria-label={label}
        value={options[key]}
        onChange={(event) => onChange({ ...options, [key]: event.target.value })}
      >
        <option value="">The reader decides</option>
        {values.map((value) => (
          <option key={value}>{value}</option>
        ))}
      </select>
    </Row>
  )
  const toggle = (
    key: 'hasRetry' | 'isRedacted' | 'hasValues' | 'isForgetful' | 'isBranded',
    label: string,
  ) => (
    <Row label={label}>
      <input
        type="checkbox"
        aria-label={label}
        checked={options[key]}
        onChange={(event) => onChange({ ...options, [key]: event.target.checked })}
      />
    </Row>
  )
  return (
    <section className="playground" aria-labelledby="options">
      <div>
        <h2 id="options">Options of the panel</h2>
        {choice('position', 'Position', ['bottom', 'left', 'right'])}
        {choice('density', 'Density', ['comfortable', 'compact'])}
        {choice('theme', 'Theme', ['system', 'light', 'dark'])}
        {toggle('hasRetry', 'Add a Retry button')}
        {toggle('hasValues', 'Draw values as a table')}
        {toggle('isRedacted', 'Hide the card and the mail address')}
        {toggle('isBranded', 'Use the colours of the app')}
        {toggle('isForgetful', 'Forget what the reader changed')}
      </div>
      <pre>
        <code>{codeOf(options)}</code>
      </pre>
    </section>
  )
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="row">
      <span>{label}</span>
      {children}
    </div>
  )
}
