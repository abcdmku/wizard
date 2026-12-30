/** A wizard with everything a reader needs to run it, and the choices it offers along the way. */
import type { AnyWizardDefinition, Run } from '@openwizard/core'

type Live = Run<AnyWizardDefinition>

/** Any result of `defineWizard`, whatever its context and services are. */
interface DemoWizard extends AnyWizardDefinition {
  readonly create: (...args: never[]) => unknown
  readonly resume: (...args: never[]) => unknown
}

export interface FlowDemo {
  readonly wizard: DemoWizard
  readonly context: unknown
  /** Called for each new run, so counters inside a fake service start over. */
  readonly deps?: () => unknown
  /** Draft for each form, by step id. */
  readonly forms?: Readonly<Record<string, Readonly<Record<string, unknown>>>>
  /** Payload for each event. */
  readonly events?: Readonly<Record<string, unknown>>
  /** Short button labels for the interactive examples on the homepage. */
  readonly eventLabels?: Readonly<Record<string, string>>
}

export interface FlowAction {
  readonly label: string
  readonly run: () => void
}

function duration(ms: number): string {
  if (ms >= 3_600_000) return `${Math.round(ms / 3_600_000)}h`
  if (ms >= 60_000) return `${Math.round(ms / 60_000)} minutes`
  return `${Math.round(ms / 1000)} seconds`
}

/** What the reader can do about each thing the run waits for. */
export function actionsFor(run: Live, demo: FlowDemo, now: number, advance: (ms: number) => void) {
  const actions: FlowAction[] = []
  const state = run.getState()
  if (state.status === 'halted') {
    const failed = Object.values(state.steps).find((step) => step.status === 'failed')
    if (failed) {
      const retry = () => void Reflect.apply(run.retry, run, [failed.id])
      actions.push({ label: `Retry ${failed.id}`, run: retry })
    }
  }
  for (const wait of run.waitingFor()) {
    const target = (): Live =>
      wait.path.reduce<Live>((owner, step) => Reflect.apply(owner.child, owner, [step]), run)
    if (wait.kind === 'view') {
      const draft = demo.forms?.[wait.step] ?? {}
      const submit = async () => {
        const form = target()
        await Reflect.apply(form.setInput, form, [wait.step, draft])
        await form.next()
      }
      actions.push({ label: 'Submit the form', run: () => void submit() })
    }
    if (wait.kind === 'event')
      for (const event of wait.events) {
        const send = () => void Reflect.apply(run.send, run, [event, demo.events?.[event] ?? {}])
        actions.push({ label: demo.eventLabels?.[event] ?? `Send ${event}`, run: send })
      }
    if ('deadline' in wait && typeof wait.deadline === 'number') {
      const left = wait.deadline - now
      actions.push({ label: `Skip ${duration(left)}`, run: () => advance(left) })
    }
  }
  return actions
}
