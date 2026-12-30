import type { RunEvent } from '@openwizard/core'
import { type ReactElement, type ReactNode, useMemo } from 'react'
import { Icon } from '../ui/Icon'
import { type EventFilter, type EventKind, KINDS, stepsIn } from './filter'

/** Text, step and kind. Each one narrows what the others leave. */
export function FilterBar({
  events,
  filter,
  onFilter,
  children,
}: {
  readonly events: readonly RunEvent[]
  readonly filter: EventFilter
  readonly onFilter: (filter: EventFilter) => void
  readonly children: ReactNode
}): ReactElement {
  const seen = useMemo(() => stepsIn(events), [events])
  const { step, ...rest } = filter
  const steps = step === undefined || seen.includes(step) ? seen : [step, ...seen]
  return (
    <div className="owd-tools">
      <div className="owd-find">
        <Icon name="search" />
        <input
          type="search"
          placeholder="Find an event"
          aria-label="Find an event"
          value={filter.text ?? ''}
          onChange={(event) => onFilter({ ...filter, text: event.target.value })}
        />
      </div>
      <select
        aria-label="Step"
        title="Show the events of one step"
        data-set={step === undefined ? undefined : ''}
        value={step ?? ''}
        onChange={(event) =>
          onFilter(event.target.value === '' ? rest : { ...filter, step: event.target.value })
        }
      >
        <option value="">All steps</option>
        {steps.map((key) => (
          <option key={key}>{key}</option>
        ))}
      </select>
      <select
        aria-label="Kind"
        title="Show one kind of event"
        data-set={(filter.kind ?? 'all') === 'all' ? undefined : ''}
        value={filter.kind ?? 'all'}
        onChange={(event) => onFilter({ ...filter, kind: event.target.value as EventKind })}
      >
        {KINDS.map(([kind, label]) => (
          <option key={kind} value={kind}>
            {label}
          </option>
        ))}
      </select>
      {children}
    </div>
  )
}
