/** What happened at a step, in the few words that fit beside its stop. */
import type { ManifestStep } from '@openwizard/core/inspect'
import type { StopChange } from '../recorder'
import type { StopKind } from './keys'

export interface StopState {
  readonly kind: StopKind
  readonly text: string
  /** The run went on from here. A branch that was never taken leads nowhere. */
  readonly left?: boolean
  readonly event?: string
  readonly received?: Readonly<Record<string, unknown>>
  readonly returned?: { readonly value: unknown }
}

/** Skip reasons that end the line instead of passing the run on. */
const DEAD_ENDS: ReadonlySet<string | undefined> = new Set([
  'not-taken',
  'needs-skipped',
  'cancelled',
])

const SKIPPED: Readonly<Record<string, string>> = {
  timeout: 'Timed out',
  fallback: 'Out of attempts',
  cancelled: 'Cancelled',
  when: 'Not needed',
}

function waitText({ kind, waitsFor, sleep }: ManifestStep): string | undefined {
  if (kind === 'view') return 'Waiting for the form'
  if (waitsFor?.length)
    return waitsFor.length > 2
      ? `Waiting for ${waitsFor.length} events`
      : `Waiting for ${waitsFor.join(' or ')}`
  return sleep === undefined ? undefined : 'Sleeping'
}

function textOf(
  { kind, attempt = 1, error, reason, to }: StopChange,
  step: ManifestStep,
  titles: ReadonlyMap<string, string>,
  event: string | undefined,
): string {
  switch (kind) {
    case 'running':
      if (reason === 'undoing') return 'Undoing'
      return attempt > 1 ? `Running attempt ${attempt}` : 'Running'
    case 'retrying':
      return `Attempt ${attempt} failed`
    case 'failed':
      return error ?? 'Failed'
    case 'undone':
      return 'Undone'
    case 'skipped':
      return SKIPPED[reason ?? ''] ?? 'Skipped'
    default: {
      const names = to?.map((key) => titles.get(key) ?? key).join(' and ')
      const parts = [
        event && `Received ${event}`,
        step.kind === 'view' && 'Submitted',
        attempt > 1 && `Done on attempt ${attempt}`,
        names && step.dynamicNext && `Went to ${names}`,
      ].filter(Boolean)
      return parts
        .map((part, i) => (i ? String(part).replace(/^./, (c) => c.toLowerCase()) : part))
        .join(', ')
        .concat(parts.length ? '' : 'Done')
    }
  }
}

/** The state of a stop after a change. Values stay until the step starts again. */
export function nextState(
  before: StopState | undefined,
  change: StopChange,
  step: ManifestStep,
  titles: ReadonlyMap<string, string>,
): StopState {
  const { kind, reason } = change
  const isFresh = kind === 'running' && before?.kind !== 'running' && before?.kind !== 'waiting'
  const isStart = isFresh && before?.kind !== 'retrying' && reason !== 'undoing'
  const kept = isStart ? undefined : before
  const name = Object.keys(change.received ?? {}).find((key) => key.startsWith('Event '))
  const event = name?.slice(6) ?? kept?.event
  const wait = kind === 'running' && reason !== 'undoing' ? waitText(step) : undefined
  const received = { ...kept?.received, ...change.received }
  if (!step.idempotent) delete received['Idempotency key']
  const returned = change.returned ?? kept?.returned
  const hasLeft =
    kind === 'skipped' ? !DEAD_ENDS.has(reason) : !['running', 'retrying'].includes(kind)
  return {
    kind: wait ? 'waiting' : kind,
    text: wait ?? textOf(change, step, titles, event),
    left: hasLeft,
    received,
    ...(event ? { event } : {}),
    ...(returned && returned.value !== undefined ? { returned } : {}),
  }
}
