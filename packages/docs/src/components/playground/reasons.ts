/** Say in words why a step is in its state, from the codes `run.explain` returns. */
import type { Manifest } from '@openwizard/core/inspect'
import { stopKey } from '../map/run-stops'
import { span } from './answers'
import type { Moment, StopDetail } from './recorder'

const PLAIN: Readonly<Record<string, string>> = {
  'run-not-started': 'The run has not started.',
  'run-halted': 'The run is stopped until the failed step is tried again or skipped.',
  'run-compensating': 'The run is undoing the steps it finished.',
  'not-current': 'Another form has to be answered first.',
  entering: 'Its enter hook has not finished.',
  retrying: 'The last attempt failed. The next one starts after a pause.',
  'when-pending': 'Its when function has not answered yet.',
  'guard-false:canEnter': 'Its canEnter function said no.',
  'guard-false:canExit': 'Its canExit function said no.',
  'concurrency-limit': 'The wizard is already running as many steps as it allows at once.',
  'auto-run-manual': 'This wizard starts a step only when the host calls startReady().',
  'skipped:not-taken': 'The route chose another way.',
  'skipped:needs-skipped': 'A step it needs was skipped.',
  'skipped:timeout': 'Nothing arrived before the deadline.',
  'skipped:when': 'Its when function returned false.',
  'skipped:command': 'The host skipped it.',
  'failed:run': 'Its run function threw an error.',
  'failed:timeout': 'Its run function took too long.',
  'failed:validation': 'The input did not match its schema.',
  'failed:interrupted': 'The process stopped while it was running.',
  'failed:compensate': 'Its compensate function threw an error.',
}

const listed = new Intl.ListFormat('en-GB')

function needs(detail: StopDetail, title: (step: string) => string): string[] {
  const steps = detail.explanation.reasons
    .filter((reason) => reason.startsWith('deps-unmet:'))
    .map((reason) => title(reason.slice('deps-unmet:'.length)))
  return steps.length > 0 ? [`It needs ${listed.format(steps)}, which has not finished.`] : []
}

/** One or more sentences. `titles` gives a step's name on the map by its `stopKey`. */
export function explainStop(
  key: string,
  moment: Moment,
  graph: Manifest,
  titles: ReadonlyMap<string, string>,
): readonly string[] {
  const detail = moment.details.get(key)
  const node = graph.nodes.find((node) => stopKey(node.path, node.id) === key)
  if (!detail || !node) return ['The run that contains this step has not started.']
  const { status, reasons } = detail.explanation
  const title = (step: string) => titles.get(stopKey(node.path, step)) ?? step
  // What is true of the step comes before what is true of the whole run.
  const known = [
    ...reasons.filter((reason) => !reason.startsWith('run-')),
    ...reasons.filter((reason) => reason.startsWith('run-')),
  ].flatMap((reason) => PLAIN[reason] ?? [])
  if (moment.phase === 'dead' && status === 'active')
    return ['The process stopped here. A new process can continue from the snapshot.']
  if (status === 'done') return ['It finished, and the run stores its output.']
  if (status === 'compensated') return ['A later step failed, so its compensate function ran.']
  if (status === 'compensating')
    return ['A later step failed, so its compensate function is running.']
  if (status === 'active') {
    const wait = moment.waits.find((wait) => stopKey(wait.path, wait.step) === key)
    if (wait && 'deadline' in wait && typeof wait.deadline === 'number')
      return [`The run does nothing until then. It gives up in ${span(wait.deadline - moment.at)}.`]
    if (wait) return ['The run does nothing until then.']
    return known.length > 0 ? known : ['Its run function has not returned yet.']
  }
  if (status === 'idle') {
    const missing = needs(detail, title)
    if (missing.length > 0) return missing
    if (known.length > 0) return known
    return [
      reasons.includes('run-terminal')
        ? 'The run ended without choosing this step.'
        : 'No step has led here yet.',
    ]
  }
  return known.length > 0 ? known : reasons.map((reason) => `Reason: ${reason}.`)
}
