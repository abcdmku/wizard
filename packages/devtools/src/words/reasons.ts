/**
 * Why a step has not started, or why it was skipped. A live run answers with the codes of
 * `run.explain(step)`. A replayed or mirrored one has no `explain`, so the same codes are read
 * from its state and the manifest.
 */

import type { ManifestEdge, ManifestStep } from '@openwizard/core/inspect'
import type { RunFacts, StepFacts } from '../facts'
import type { FlowIndex } from '../flow-index'
import { listOf } from './list'

export interface ReasonContext {
  readonly path: readonly string[]
  readonly node: ManifestStep | undefined
  readonly edges: readonly ManifestEdge[]
  readonly index: FlowIndex
}

const TERMINAL = new Set(['done', 'failed', 'cancelled'])
const SETTLED = new Set(['done', 'skipped'])

export function reasonCodes(run: RunFacts, step: StepFacts, node: ManifestStep | undefined) {
  const codes: string[] = []
  if (run.status === 'idle') codes.push('run-not-started')
  else if (TERMINAL.has(run.status)) codes.push('run-terminal')
  else if (run.status === 'compensating') codes.push('run-compensating')
  else if (run.status === 'halted') codes.push('run-halted')
  if (step.status === 'skipped') codes.push(`skipped:${step.skipReason ?? 'unknown'}`)
  if (step.status !== 'idle') return codes
  if (step.pendingActivation !== true) codes.push('not-activated')
  for (const need of Object.values(node?.needs ?? {})) {
    const open = need.steps.filter((id) => !SETTLED.has(run.steps[id]?.status ?? 'idle'))
    if (need.kind === 'any' ? open.length === need.steps.length : open.length > 0)
      for (const id of open) codes.push(`deps-unmet:${id}`)
  }
  return codes
}

/** Sentences for the codes that matter to a step in this state. Done steps need no reason. */
export function reasonSentences(
  codes: readonly string[],
  status: StepFacts['status'],
  context: ReasonContext,
): readonly string[] {
  if (status === 'active') return codes.flatMap((code) => ACTIVE[code] ?? [])
  if (status === 'skipped' || status === 'cancelled')
    return codes.flatMap((code) =>
      code.startsWith('skipped:') ? skipSentence(code.slice(8), context) : [],
    )
  if (status !== 'idle') return []
  const has = (code: string) => codes.includes(code)
  if (has('run-terminal')) return ['The run ended without reaching it.']
  if (has('run-halted')) return ['The run has halted, so nothing new starts.']
  if (has('run-compensating')) return ['The run is undoing its work, so nothing new starts.']
  const blocked = blockers(codes, context)
  if (blocked.length > 0) return blocked
  const held = codes.flatMap((code) => HELD[code] ?? [])
  return held.length > 0 ? held : ['It starts in a moment.']
}

const ACTIVE: Readonly<Record<string, string>> = {
  entering: 'Its enter hook is still running.',
  'not-current': 'Another form is open in front of it.',
  'guard-false:canExit': 'Its canExit check refused to leave.',
}

const HELD: Readonly<Record<string, string>> = {
  'when-pending': 'Its when check has not answered yet.',
  'concurrency-limit': 'Other steps are using every slot the wizard allows.',
  'auto-run-manual': 'This wizard starts steps by hand. Call run.startStep with its id.',
  'guard-false:canEnter': 'Its canEnter check refused to open it.',
  'nav-busy': 'The run is moving between steps.',
}

function blockers(codes: readonly string[], context: ReasonContext): readonly string[] {
  const { path, index } = context
  const sentences: string[] = []
  const unmet = codes.filter((code) => code.startsWith('deps-unmet:')).map((code) => code.slice(11))
  if (codes.includes('not-activated')) sentences.push(...leadIn(context, unmet))
  if (unmet.length > 0) {
    const names = listOf([...new Set(unmet)].map((id) => index.title(path, id)))
    sentences.push(`It needs ${names} to finish first.`)
  }
  return sentences
}

/** What has to happen before anything leads to the step, apart from the needs it still misses. */
function leadIn({ path, node, edges, index }: ReasonContext, unmet: readonly string[]) {
  const from = (kind: ManifestEdge['kind']) =>
    edges
      .filter((edge) => edge.kind === kind && edge.from !== null && !unmet.includes(edge.from))
      .map((edge) => index.title(path, edge.from ?? ''))
  const routes = from('route')
  const timeouts = from('timeout')
  const fallbacks = from('fallback')
  const next = from('next')
  const sentences: string[] = []
  if (routes.length > 0) sentences.push(`It runs only if ${listOf(routes, 'or')} chooses it.`)
  if (timeouts.length > 0) sentences.push(`It runs if ${listOf(timeouts, 'or')} times out.`)
  if (fallbacks.length > 0) sentences.push(`It runs if ${listOf(fallbacks, 'or')} fails.`)
  if (sentences.length === 0 && next.length > 0)
    sentences.push(`It starts after ${listOf(next, 'or')}.`)
  if (sentences.length > 0 || unmet.length > 0) return sentences
  return [node?.start === true ? 'It starts with the run.' : 'No step has led here yet.']
}

function skipSentence(reason: string, { path, edges, index }: ReasonContext): readonly string[] {
  switch (reason) {
    case 'when':
      return ['Its when check returned false.']
    case 'command':
      return ['Someone skipped it by hand.']
    case 'needs-skipped':
      return ['A step it needs was skipped.']
    case 'fallback':
      return ['It failed, so its fallback ran instead.']
    case 'timeout':
      return ['Nothing arrived before its deadline.']
    case 'not-taken': {
      const router = edges.find((edge) => edge.kind === 'route' && edge.from !== null)?.from
      return [`${router ? index.title(path, router) : 'The run'} chose another branch.`]
    }
    default:
      return []
  }
}
