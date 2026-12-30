/** Everything about one step: what it is for, what it got, what it gave back, and what is around it. */
import type { ManifestStep } from '@openwizard/core/inspect'
import { toFlowMap } from '@openwizard/core/inspect'
import type { FlowInfo } from './catalog'
import { copyIcon } from './clipboard'
import { casesThrough } from './coverage'
import { h, plural } from './dom'
import { iconButton, statusIcon } from './icons'
import { stopKey } from './keys'
import { sentence } from './map'
import type { Path } from './path'
import { format } from './report'
import { isSettled, outcomeOf } from './results'
import type { StopState } from './words'

export function valueBlock(name: string, value: unknown): HTMLElement {
  const text = format(value)
  return h(
    'div',
    { class: 'value' },
    h(
      'div',
      { class: 'value-name' },
      h('span', {}, name),
      copyIcon(`Copy ${name}`, () => text),
    ),
    h('pre', { tabindex: 0 }, text),
  )
}

const section = (title: string, ...content: (Node | string)[]) =>
  h('section', { class: 'detail-section' }, h('h3', {}, title), ...content)

/** The outputs that a step reads, as they were at this moment. */
function needsOf({ needs, path }: ManifestStep, { stops }: Path): [string, unknown][] {
  return Object.entries(needs ?? {}).flatMap(([name, { steps }]) => {
    const values = steps.flatMap((id) => stops.get(stopKey(path, id))?.returned ?? [])
    const [first] = values
    return first ? [[`needs.${name}`, first.value] as [string, unknown]] : []
  })
}

function around({ flow }: FlowInfo, step: ManifestStep) {
  const inWizard = flow.graph.edges.filter(
    (edge) => stopKey(edge.path, '') === stopKey(step.path, ''),
  )
  const unique = (ids: readonly (string | null)[]) => [
    ...new Set(ids.flatMap((id) => (id === null ? [] : stopKey(step.path, id)))),
  ]
  return {
    before: unique(inWizard.filter((edge) => edge.to === step.id).map((edge) => edge.from)),
    after: unique(inWizard.filter((edge) => edge.from === step.id).map((edge) => edge.to)),
  }
}

interface StepOptions {
  readonly info: FlowInfo
  readonly step: string
  /** What is on the map. */
  readonly path: Path | undefined
  /** The values belong to one case, not to a route or to all cases. */
  readonly hasValues: boolean
  readonly select: (step: string) => void
}

function stateLine(state: StopState | undefined): HTMLElement {
  const icon = statusIcon()
  icon.set(state?.kind ?? 'idle')
  return h(
    'p',
    { class: 'step-state', 'data-state': state?.kind ?? 'idle' },
    icon.element,
    state?.text || (state ? 'Runs' : 'Not reached'),
  )
}

function reachText(info: FlowInfo, step: string): string {
  const settled = info.runs.filter((item) => isSettled(outcomeOf(item))).length
  const cases = casesThrough(info, step).length
  const routes = info.routes.filter((route) => route.steps.includes(step)).length
  const tested = settled
    ? `${cases} of ${plural(settled, 'finished case')} reached it.`
    : 'No case has run yet.'
  return `${tested} ${routes} of ${plural(info.routes.length, 'route')} ${routes === 1 ? 'goes' : 'go'} through it.`
}

export function stepCard({ info, step: key, path, hasValues, select }: StepOptions): HTMLElement {
  const step = info.steps.get(key)
  if (!step) return h('p', { class: 'empty' }, 'This step is not in the workflow any more.')
  const state = path?.stops.get(key)
  const isStarted = state !== undefined && state.kind !== 'skipped'
  const received = isStarted && path ? needsOf(step, path) : []
  received.push(...Object.entries(state?.received ?? {}))
  const { before, after } = around(info, step)
  const links = (keys: readonly string[]) =>
    h(
      'ul',
      { class: 'links' },
      ...keys.map((other) =>
        h(
          'li',
          {},
          h(
            'button',
            { type: 'button', click: () => select(other) },
            info.titles.get(other) ?? other,
          ),
        ),
      ),
    )
  const notes = toFlowMap(info.flow.graph).stops.find((stop) => stop.step === step)?.notes ?? []
  return h(
    'article',
    { class: 'step-card', 'aria-label': 'Step' },
    h(
      'div',
      { class: 'step-card-head' },
      h('h3', {}, info.titles.get(key) ?? step.id),
      h('code', {}, [...step.path, step.id].join(' / ')),
      iconButton({ name: 'close', label: 'Close step', keys: 'Escape', click: () => select('') }),
    ),
    ...(path ? [stateLine(state)] : []),
    ...(step.description ? [h('p', {}, step.description)] : []),
    ...(notes.length ? [h('p', { class: 'muted' }, `${sentence(notes)}.`)] : []),
    ...(hasValues && received.length
      ? [section('Received', ...received.map(([name, value]) => valueBlock(name, value)))]
      : []),
    ...(hasValues && state?.returned
      ? [section('Returned', valueBlock('output', state.returned.value))]
      : []),
    section('Comes after', before.length ? links(before) : h('p', {}, 'The run starts here.')),
    section(
      'Can lead to',
      after.length ? links(after) : h('p', {}, 'Nothing. The run can end here.'),
    ),
    section('Tests', h('p', {}, reachText(info, key))),
  )
}
