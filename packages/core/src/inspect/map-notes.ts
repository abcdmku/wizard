/**
 * What a reader needs to know about a step before opening it, as short phrases beside its stop.
 * @internal
 */

import { duration } from './mermaid-syntax'
import type { ManifestStep } from './types'

/** How long a step may take and how often it runs. */
export function limitNotes({ sleep, each, retry, timeout }: ManifestStep): string[] {
  const notes: string[] = []
  if (sleep !== undefined)
    notes.push(sleep === 'dynamic' ? 'Sleeps until a deadline' : `Sleeps ${duration(sleep)}`)
  if (each)
    notes.push(each.concurrency ? `Per item, ${each.concurrency} at a time` : 'Once per item')
  if (retry) notes.push(retry.retries === 1 ? 'Retries once' : `Retries ${retry.retries} times`)
  if (timeout !== undefined) notes.push(`Times out after ${duration(timeout)}`)
  return notes
}

/** `hidden` is the number of steps a collapsed child leaves out of the map. */
export function stepNotes(step: ManifestStep, hidden?: number): string[] {
  const { child, waitsFor } = step
  const notes: string[] = []
  if (step.kind === 'view') notes.push('Form')
  if (child) notes.push(`Runs ${child.name}`)
  if (hidden !== undefined) notes.push(hidden === 1 ? '1 step' : `${hidden} steps`)
  if (waitsFor)
    notes.push(
      waitsFor.length === 1 ? `Waits for ${waitsFor[0]}` : `Waits for ${waitsFor.length} events`,
    )
  notes.push(...limitNotes(step))
  if (step.hooks.includes('when')) notes.push('May skip')
  if (step.compensable) notes.push('Can be undone')
  return notes
}

/** `Waits for paid, times out after 15m`. */
export function sentence(notes: readonly string[]): string {
  return notes
    .map((note, i) => (i ? note.charAt(0).toLowerCase() + note.slice(1) : note))
    .join(', ')
}
