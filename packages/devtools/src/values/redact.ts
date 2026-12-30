/**
 * Values are hidden before anything reads them, so no sentence, tooltip or copied line can hold
 * one by accident.
 */

import type { RunEvent } from '@openwizard/core'
import type { Reading } from '../facts'
import { isProjectedState, type ProjectedState, type SnapshotLike } from '../types'

/**
 * Called for every field of an input, output or error, like the replacer of `JSON.stringify`.
 * Returns what may be shown.
 * @public
 */
export type Redact = (key: string, value: unknown) => unknown

const isPlain = (value: unknown): value is Readonly<Record<string, unknown>> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

function mapValues<T, R>(record: Readonly<Record<string, T>>, change: (value: T) => R) {
  return Object.fromEntries(Object.entries(record).map(([key, value]) => [key, change(value)]))
}

function deep(key: string, value: unknown, redact: Redact): unknown {
  const shown = redact(key, value)
  if (Array.isArray(shown)) return shown.map((item, index) => deep(String(index), item, redact))
  if (!isPlain(shown)) return shown
  return Object.fromEntries(
    Object.entries(shown).map(([name, inner]) => [name, deep(name, inner, redact)]),
  )
}

/** The sentences read `error.message` and the list of issues, whatever `redact` returned. */
function inShape(key: string, value: unknown): unknown {
  if (key === 'issues') return Array.isArray(value) ? value : []
  if (key !== 'error') return value
  const error = isPlain(value) ? value : { message: value }
  return { ...error, message: String(error.message ?? 'hidden') }
}

function hide<T extends object>(target: T, fields: readonly string[], redact: Redact): T {
  const hidden = Object.entries(target)
    .filter(([key, value]) => value !== undefined && fields.includes(key))
    .map(([key, value]) => [key, inShape(key, deep(key, value, redact))])
  return hidden.length === 0 ? target : { ...target, ...Object.fromEntries(hidden) }
}

const STEP_FIELDS = ['input', 'output', 'issues', 'error']
const EVENT_FIELDS = ['error', 'issues', 'value', 'reason', 'message']

export function redactReading(reading: Reading, redact: Redact | undefined): Reading {
  if (reading === undefined || redact === undefined) return reading
  return isProjectedState(reading) ? projected(reading, redact) : snapshot(reading, redact)
}

function projected(state: ProjectedState, redact: Redact): ProjectedState {
  const child = (value: unknown): unknown => {
    if (Array.isArray(value)) return value.map(child)
    return isProjectedState(value) ? projected(value, redact) : value
  }
  const steps = mapValues(state.steps, (step) => ({
    ...hide(step, STEP_FIELDS, redact),
    child: child(step.child),
  }))
  return { ...hide(state, ['output'], redact), steps }
}

function snapshot({ state, children }: SnapshotLike, redact: Redact): SnapshotLike {
  const { failure } = state
  return {
    state: {
      ...hide(state, ['output'], redact),
      ...(failure === undefined ? {} : { failure: hide(failure, ['error'], redact) }),
      steps: mapValues(state.steps, (step) => hide(step, STEP_FIELDS, redact)),
    },
    children: mapValues(children, (child) => child && snapshot(child, redact)),
  }
}

export function redactEvent(event: RunEvent, redact: Redact | undefined): RunEvent {
  return redact === undefined ? event : hide(event, EVENT_FIELDS, redact)
}
