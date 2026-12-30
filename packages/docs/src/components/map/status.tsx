import type { RunPhase } from './use-flow-run'

const LABEL: Readonly<Record<RunPhase, string>> = {
  idle: 'Ready',
  running: 'Running',
  waiting: 'Waiting',
  halted: 'Halted',
  failed: 'Failed',
  dead: 'Process stopped',
  done: 'Completed',
}

export function StatusChip({ phase }: { readonly phase: RunPhase }) {
  return (
    <span className="chip" data-phase={phase}>
      {LABEL[phase]}
    </span>
  )
}
