import { toFlowMap } from '@openwizard/core/inspect'
import { stopKey, trackKey } from '../../e2e/explorer/keys.ts'
import { stepName } from './flow-paths.mjs'

const words = {
  route: (target) => `goes to ${target}`,
  timeout: (target) => `times out, then ${target}`,
  fallback: (target) => `runs out of attempts, then ${target}`,
}

/**
 * Turn the routes of one plan into what a map shows: the stops to light, the optional lines to
 * follow, and a phrase at each stop that decides something.
 */
export function describeRoute(graph) {
  const keys = new Map()
  const titles = new Map(
    toFlowMap(graph).stops.map(({ step, title }) => [stopKey(step.path, step.id), title]),
  )
  // The plan prints decisions as labels. Look each one up instead of parsing ids out of the text.
  const decisions = new Map()
  for (const { path, id, waitsFor = [] } of graph.nodes) {
    const name = stepName(path, id)
    const step = stopKey(path, id)
    keys.set(name, step)
    for (const event of waitsFor)
      decisions.set(`${name} receives ${event}`, { step, text: `receives ${event}` })
    decisions.set(`Skip ${name}`, { step, text: 'is skipped' })
    decisions.set(`Run ${name}`, { step, text: 'runs' })
  }
  for (const { path, from, to, kind } of graph.edges) {
    const word = words[kind]
    if (!word) continue
    const step = stopKey(path, from)
    const arrow = kind === 'route' ? '→' : `${kind} →`
    const target = stopKey(path, to)
    decisions.set(`${stepName(path, from)} ${arrow} ${stepName(path, to)}`, {
      step,
      text: word(titles.get(target)),
      track: trackKey(step, target),
    })
  }
  const find = (label) => {
    const decision = decisions.get(label)
    if (!decision) throw new Error(`Unknown decision ${label}`)
    return decision
  }
  return ({ steps, choices }) => {
    const found = choices.map(find)
    return {
      title: found.map(({ step, text }) => `${titles.get(step)} ${text}`).join(', '),
      steps: steps.map((name) => keys.get(name)),
      choices: found.map(({ step, text }) => ({ step, text })),
      tracks: found.flatMap(({ track }) => track ?? []),
    }
  }
}
